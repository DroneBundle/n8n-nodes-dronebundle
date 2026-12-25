import type { IDataObject, INodeProperties } from 'n8n-workflow';

import {
	getId,
	getLimit,
	paginationFields,
	pick,
	segment,
	simplifyField,
	type ActionHandler,
} from '../helpers';
import { apiRequest, apiRequestAllItems } from '../transport';

const LIST_FIELDS = [
	'id',
	'email',
	'first_name',
	'last_name',
	'role',
	'status',
	'title',
	'phone_number',
];

const DETAIL_FIELDS = [
	'id',
	'email',
	'first_name',
	'last_name',
	'role',
	'title',
	'phone_number',
	'pilot_certificate_number',
];

export const teamMemberProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['teamMember'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Retrieve a team member',
				action: 'Get team member',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of team members',
				action: 'Get many team members',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Team Member Name or ID',
		name: 'teamMemberId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getTeamMembers' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: { show: { resource: ['teamMember'], operation: ['get'] } },
	},
	...paginationFields('teamMember'),
	simplifyField('teamMember', ['get', 'getAll']),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['teamMember'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Role',
				name: 'role',
				type: 'options',
				options: [
					{ name: 'Admin', value: 'root' },
					{ name: 'Client', value: 'client' },
					{ name: 'Ops Lead', value: 'ops_lead' },
					{ name: 'Pilot', value: 'pilot' },
					{ name: 'Project Manager', value: 'project_manager' },
				],
				default: 'pilot',
			},
		],
	},
];

export const teamMemberActions: Record<string, ActionHandler> = {
	async get(itemIndex) {
		const id = getId.call(this, 'teamMemberId', itemIndex);
		const member = await apiRequest.call(this, 'GET', `/v1/team/${segment(id)}`, { itemIndex });
		return this.getNodeParameter('simplify', itemIndex, true)
			? pick(member, DETAIL_FIELDS)
			: member;
	},

	async getAll(itemIndex) {
		const { role } = this.getNodeParameter('filters', itemIndex, {}) as IDataObject;
		const members = await apiRequestAllItems.call(
			this,
			'/v1/team',
			'team',
			{ qs: role ? { role } : {}, itemIndex },
			getLimit.call(this, itemIndex),
		);
		return this.getNodeParameter('simplify', itemIndex, true)
			? members.map((member) => pick(member, LIST_FIELDS))
			: members;
	},
};
