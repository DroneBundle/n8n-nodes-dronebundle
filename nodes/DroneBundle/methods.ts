import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';

import { BUILT_IN_STATUSES } from './fields';
import { segment } from './helpers';
import { apiRequest, apiRequestAllItems, send } from './transport';

const MAX_SEARCH_PAGES = 10;
const ENOUGH_RESULTS = 20;

const byName = (a: INodePropertyOptions, b: INodePropertyOptions) => a.name.localeCompare(b.name);

async function searchPages(
	this: ILoadOptionsFunctions,
	path: string,
	key: string,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const wanted = filter?.trim().toLowerCase();
	const results: INodeListSearchItems[] = [];
	let cursor = paginationToken;

	for (let page = 0; page < MAX_SEARCH_PAGES; page++) {
		const response = await apiRequest.call(this, 'GET', path, { qs: cursor ? { cursor } : {} });
		for (const item of (response[key] as IDataObject[] | undefined) ?? []) {
			const name = String(item.name ?? item.id);
			if (!wanted || name.toLowerCase().includes(wanted)) {
				results.push({ name, value: String(item.id) });
			}
		}
		cursor = typeof response.cursor === 'string' ? response.cursor : undefined;
		if (!cursor || results.length >= ENOUGH_RESULTS) {
			break;
		}
	}

	return { results, paginationToken: cursor };
}

export async function searchProjects(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	return await searchPages.call(this, '/v1/projects', 'projects', filter, paginationToken);
}

export async function searchJobs(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const projectId = this.getCurrentNodeParameter('projectId', { extractValue: true });
	if (!projectId) {
		return { results: [] };
	}
	return await searchPages.call(
		this,
		`/v1/projects/${segment(projectId)}/jobs`,
		'jobs',
		filter,
		paginationToken,
	);
}

const toLabel = (key: string) =>
	key
		.split('_')
		.filter(Boolean)
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join(' ');

const withStatusesInUse = (items: IDataObject[]): INodePropertyOptions[] => {
	const custom = new Set(
		items.filter((item) => item.uses_custom_pipeline === true).map((item) => String(item.status)),
	);
	const own = [...custom].map((value) => ({ name: toLabel(value), value })).sort(byName);
	return [...own, ...BUILT_IN_STATUSES.filter(({ value }) => !custom.has(String(value)))];
};

const LISTS = {
	projects: { path: '/v1/projects', older: 'Older Projects' },
	jobs: { path: '/v1/jobs', older: 'Older Jobs' },
};

async function getStatuses(
	this: ILoadOptionsFunctions,
	kind: keyof typeof LISTS,
): Promise<INodePropertyOptions[]> {
	const { path, older } = LISTS[kind];
	const { statusCode, body } = await send.call(this, 'GET', '/v1/statuses');
	if (statusCode !== 200) {
		const response = await apiRequest.call(this, 'GET', path, { qs: { limit: 100 } });
		return withStatusesInUse((response[kind] as IDataObject[] | undefined) ?? []);
	}

	const { uses_custom_pipeline: hasOwnStatuses, statuses } = body[kind] as IDataObject;
	const accepted = (statuses as IDataObject[]).map(({ key, label }) => ({
		name: String(label),
		value: String(key),
	}));
	if (hasOwnStatuses !== true || this.getCurrentNodeParameter('operation') === 'create') {
		return accepted;
	}

	const own = new Set(accepted.map(({ value }) => value));
	return [
		...accepted,
		...BUILT_IN_STATUSES.filter(({ value }) => !own.has(String(value))).map(({ name, value }) => ({
			name: `${name} (${older})`,
			value,
		})),
	];
}

export async function getProjectStatuses(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	return await getStatuses.call(this, 'projects');
}

export async function getJobStatuses(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	return await getStatuses.call(this, 'jobs');
}

export async function getJobTypes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const types = await apiRequestAllItems.call(
		this,
		'/v1/job-types',
		'job_types',
		{},
		Infinity,
		(type) => type.removed !== true,
	);
	return types.map(({ id, name }) => ({ name: String(name), value: String(id) })).sort(byName);
}

export async function getCustomJobTypes(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const types = await apiRequestAllItems.call(
		this,
		'/v1/job-types',
		'job_types',
		{},
		Infinity,
		(type) => type.is_predefined !== true,
	);
	return types
		.map(({ id, name, removed }) => ({
			name: removed === true ? `${String(name)} (Removed)` : String(name),
			value: String(id),
		}))
		.sort(byName);
}

const memberName = ({ first_name, last_name, email, id }: IDataObject) =>
	[first_name, last_name].filter(Boolean).join(' ') || String(email ?? id);

export async function getPilots(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const pilots = await apiRequestAllItems.call(this, '/v1/team', 'team', {
		qs: { role: 'pilot' },
	});
	return pilots.map((pilot) => ({ name: memberName(pilot), value: String(pilot.id) })).sort(byName);
}

export async function getTeamMembers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const members = await apiRequestAllItems.call(this, '/v1/team', 'team');
	return members
		.map((member) => ({ name: memberName(member), value: String(member.id) }))
		.sort(byName);
}
