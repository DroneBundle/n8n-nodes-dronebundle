import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'https://api.dronebundle.com';

const CREDENTIAL = 'droneBundleApi';
const MAX_PAGES = 1000;

export type RequestContext = IExecuteFunctions | IHookFunctions | ILoadOptionsFunctions;

export interface ApiResponse {
	statusCode: number;
	body: IDataObject;
}

interface RequestOptions {
	body?: IDataObject;
	qs?: IDataObject;
	itemIndex?: number;
}

const CHECK_KEY = 'Check the API key in your DroneBundle credential.';
const NEW_KEY = 'Create a new key on the API Keys page in DroneBundle.';

const HINTS: Record<string, string> = {
	unknown_error: CHECK_KEY,
	invalid_api_key: CHECK_KEY,
	api_key_expired: NEW_KEY,
	api_key_inactive: NEW_KEY,
	read_only_access:
		'This key can only read. Create a key with Full Access on the API Keys page in DroneBundle.',
	enterprise_required: 'API keys work on the Enterprise plan and during the free trial.',
};

const toRequest = (
	method: IHttpRequestMethods,
	baseUrl: string,
	path: string,
	{ body, qs }: RequestOptions,
): IHttpRequestOptions => ({
	method,
	url: `${baseUrl.replace(/\/+$/, '')}${path}`,
	headers: { 'User-Agent': 'n8n-nodes-dronebundle' },
	json: true,
	returnFullResponse: true,
	ignoreHttpStatusErrors: true,
	...(body && { body }),
	...(qs && { qs }),
});

const toResponse = ({ statusCode, body }: { statusCode: number; body: unknown }): ApiResponse => ({
	statusCode,
	body:
		typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as IDataObject) : {},
});

export async function send(
	this: RequestContext,
	method: IHttpRequestMethods,
	path: string,
	options: RequestOptions = {},
): Promise<ApiResponse> {
	const { baseUrl } = await this.getCredentials(CREDENTIAL);
	return toResponse(
		await this.helpers.httpRequestWithAuthentication.call(
			this,
			CREDENTIAL,
			toRequest(method, String(baseUrl || DEFAULT_BASE_URL), path, options),
		),
	);
}

export function toApiError(
	context: RequestContext,
	{ statusCode, body }: ApiResponse,
	itemIndex?: number,
	hint?: string,
): NodeApiError {
	const message =
		body.code_name === 'unknown_error'
			? 'The API key is not valid'
			: String(body.message || `DroneBundle answered with status ${statusCode}`);
	const description =
		hint ??
		HINTS[String(body.code_name)] ??
		(statusCode === 429 ? 'Wait a moment, then run the workflow again.' : undefined);

	return new NodeApiError(
		context.getNode(),
		{ message, statusCode },
		{
			message,
			httpCode: String(statusCode),
			...(description && { description }),
			...(itemIndex !== undefined && { itemIndex }),
		},
	);
}

export async function apiRequest(
	this: RequestContext,
	method: IHttpRequestMethods,
	path: string,
	options: RequestOptions = {},
): Promise<IDataObject> {
	const response = await send.call(this, method, path, options);
	if (response.statusCode >= 300) {
		throw toApiError(this, response, options.itemIndex);
	}
	return response.body;
}

export async function publicRequest(
	this: RequestContext,
	path: string,
	options: RequestOptions = {},
): Promise<IDataObject> {
	const response = toResponse(
		await this.helpers.httpRequest(toRequest('GET', DEFAULT_BASE_URL, path, options)),
	);
	if (response.statusCode >= 300) {
		throw toApiError(this, response, options.itemIndex);
	}
	return response.body;
}

export async function apiRequestAllItems(
	this: RequestContext,
	path: string,
	key: string,
	{ qs = {}, itemIndex }: RequestOptions = {},
	limit = Infinity,
	keep: (item: IDataObject) => boolean = () => true,
): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	let cursor: string | undefined;

	for (let page = 0; page < MAX_PAGES && items.length < limit; page++) {
		const response = await apiRequest.call(this, 'GET', path, {
			qs: { ...qs, ...(cursor && { cursor }) },
			itemIndex,
		});
		const found = Array.isArray(response[key]) ? (response[key] as IDataObject[]) : [];
		items.push(...found.filter(keep));

		const next = typeof response.cursor === 'string' ? response.cursor : undefined;
		if (!next || next === cursor) {
			break;
		}
		cursor = next;
	}

	return items.slice(0, limit);
}
