import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { apiRequest, apiRequestAllItems, send, toApiError } from '../DroneBundle/transport';
import { isSignedBy } from './signature';

const sameEvents = (a: unknown, b: string[]) =>
	Array.isArray(a) && a.length === b.length && b.every((event) => a.includes(event));

async function removeWebhook(this: IHookFunctions, id: unknown): Promise<void> {
	const response = await send.call(
		this,
		'DELETE',
		`/v1/webhooks/${encodeURIComponent(String(id))}`,
	);
	if (response.statusCode >= 300 && response.statusCode !== 404) {
		throw toApiError(this, response);
	}
}

export class DroneBundleTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'DroneBundle Trigger',
		name: 'droneBundleTrigger',
		icon: {
			light: 'file:../../icons/dronebundle.light.svg',
			dark: 'file:../../icons/dronebundle.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when a project, job or drone map changes in DroneBundle',
		defaults: { name: 'DroneBundle Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'droneBundleApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [
					{ name: 'Job Created', value: 'job.created' },
					{ name: 'Job Deleted', value: 'job.deleted' },
					{ name: 'Job Type Created', value: 'job_type.created' },
					{ name: 'Job Type Deleted', value: 'job_type.deleted' },
					{ name: 'Job Updated', value: 'job.updated' },
					{ name: 'Map Cancelled', value: 'scan.cancelled' },
					{ name: 'Map Created', value: 'scan.created' },
					{ name: 'Map Failed', value: 'scan.failed' },
					{ name: 'Map Ready', value: 'scan.ready' },
					{ name: 'Project Created', value: 'project.created' },
					{ name: 'Project Deleted', value: 'project.deleted' },
					{ name: 'Project Updated', value: 'project.updated' },
				],
				default: [],
				description: 'The events that start the workflow',
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default');
				const events = this.getNodeParameter('events') as string[];
				const saved = this.getWorkflowStaticData('node');
				const webhooks = await apiRequestAllItems.call(this, '/v1/webhooks', 'webhooks');

				let exists = false;
				for (const webhook of webhooks.filter((candidate) => candidate.url === url)) {
					const usable =
						!exists &&
						webhook.id === saved.webhookId &&
						Boolean(saved.webhookSecret) &&
						webhook.status === 'active' &&
						sameEvents(webhook.event_types, events);
					if (usable) {
						exists = true;
					} else {
						await removeWebhook.call(this, webhook.id);
					}
				}
				return exists;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const url = this.getNodeWebhookUrl('default');
				if (!url?.startsWith('https://')) {
					throw new NodeOperationError(
						this.getNode(),
						'DroneBundle can only reach n8n at a public https address',
						{
							description: `This n8n gives out ${url}. Set WEBHOOK_URL to the public https address of your n8n, then try again.`,
						},
					);
				}

				const name = `n8n: ${this.getWorkflow().name ?? 'workflow'}`.slice(0, 100);
				const webhook = await apiRequest.call(this, 'POST', '/v1/webhooks', {
					body: { name, url, event_types: this.getNodeParameter('events') as string[] },
				});
				const saved = this.getWorkflowStaticData('node');
				saved.webhookId = webhook.id;
				saved.webhookSecret = webhook.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const saved = this.getWorkflowStaticData('node');
				if (saved.webhookId) {
					await removeWebhook.call(this, saved.webhookId);
					delete saved.webhookId;
					delete saved.webhookSecret;
				}
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const { webhookSecret } = this.getWorkflowStaticData('node');

		if (!isSignedBy(webhookSecret, request.rawBody, request.headers['x-dronebundle-signature'])) {
			this.getResponseObject().status(401).send('Unauthorized').end();
			return { noWebhookResponse: true };
		}

		return {
			workflowData: [this.helpers.returnJsonArray(this.getBodyData() as IDataObject)],
		};
	}
}
