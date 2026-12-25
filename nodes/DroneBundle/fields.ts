import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

const FROM_LIST =
	'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>';

export const BUILT_IN_STATUSES: INodePropertyOptions[] = [
	{ name: 'Draft', value: 'draft' },
	{ name: 'Not Started', value: 'not_started' },
	{ name: 'Planned', value: 'planned' },
	{ name: 'In Progress', value: 'in_progress' },
	{ name: 'On Hold', value: 'on_hold' },
	{ name: 'Weather Delayed', value: 'weather_delayed' },
	{ name: 'Technical Issues', value: 'technical_issues' },
	{ name: 'Completed', value: 'completed' },
	{ name: 'Cancelled', value: 'cancelled' },
	{ name: 'Aborted', value: 'aborted' },
	{ name: 'Other', value: 'other' },
];

type Placement = Pick<INodeProperties, 'displayOptions' | 'required'>;

export const projectField = (placement: Placement = {}): INodeProperties => ({
	displayName: 'Project',
	name: 'projectId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	description:
		'The project to use. In a workspace with Jobs only, each job has its own project with the same name.',
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a project...',
			typeOptions: { searchListMethod: 'searchProjects', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 01964c6b-7a3e-7f00-8000-abc123def456',
		},
	],
	...placement,
});

export const jobField = (placement: Placement = {}): INodeProperties => ({
	displayName: 'Job',
	name: 'jobId',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	description: 'The job to use',
	typeOptions: { loadOptionsDependsOn: ['projectId.value'] },
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a job...',
			typeOptions: { searchListMethod: 'searchJobs', searchable: true },
		},
		{
			displayName: 'By ID',
			name: 'id',
			type: 'string',
			placeholder: 'e.g. 019d4350-a1b2-7c3d-8e4f-567890abcdef',
		},
	],
	...placement,
});

export const statusField = (kind: 'Project' | 'Job'): INodeProperties => ({
	displayName: 'Status Name or ID',
	name: 'status',
	type: 'options',
	typeOptions: { loadOptionsMethod: `get${kind}Statuses` },
	default: '',
	description: `The statuses of your workspace. ${FROM_LIST}.`,
});

export const statusReasonField: INodeProperties = {
	displayName: 'Status Reason',
	name: 'other_status_reason',
	type: 'string',
	default: '',
	description: 'Needed when the status is Other. Up to 200 characters.',
};

export const jobTypeField = (placement: Placement = {}): INodeProperties => ({
	displayName: 'Job Type Name or ID',
	name: 'type',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getJobTypes' },
	default: '',
	description:
		'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	...placement,
});

export const pilotsField = (placement: Placement = {}): INodeProperties => ({
	displayName: 'Pilot Names or IDs',
	name: 'pilots',
	type: 'multiOptions',
	typeOptions: { loadOptionsMethod: 'getPilots' },
	default: [],
	description:
		'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	...placement,
});

export const externalIdField: INodeProperties = {
	displayName: 'External ID',
	name: 'external_id',
	type: 'string',
	default: '',
	description: 'The ID of this record in your own system. Up to 255 characters.',
};
