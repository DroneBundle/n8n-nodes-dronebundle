import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { airspaceActions, airspaceProperties } from './actions/airspace';
import { jobActions, jobProperties } from './actions/job';
import { jobTypeActions, jobTypeProperties } from './actions/jobType';
import { projectActions, projectProperties } from './actions/project';
import { teamMemberActions, teamMemberProperties } from './actions/teamMember';
import type { ActionHandler } from './helpers';
import {
	getCustomJobTypes,
	getJobStatuses,
	getJobTypes,
	getPilots,
	getProjectStatuses,
	getTeamMembers,
	searchJobs,
	searchProjects,
} from './methods';

const ACTIONS: Record<string, Record<string, ActionHandler>> = {
	airspace: airspaceActions,
	job: jobActions,
	jobType: jobTypeActions,
	project: projectActions,
	teamMember: teamMemberActions,
};

export class DroneBundle implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'DroneBundle',
		name: 'droneBundle',
		icon: {
			light: 'file:../../icons/dronebundle.light.svg',
			dark: 'file:../../icons/dronebundle.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Manage drone projects, jobs and pilots, and check airspace',
		defaults: { name: 'DroneBundle' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'droneBundleApi',
				required: true,
				displayOptions: { show: { resource: ['job', 'jobType', 'project', 'teamMember'] } },
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Airspace', value: 'airspace' },
					{ name: 'Job', value: 'job' },
					{ name: 'Job Type', value: 'jobType' },
					{ name: 'Project', value: 'project' },
					{ name: 'Team Member', value: 'teamMember' },
				],
				default: 'job',
			},
			...airspaceProperties,
			...jobProperties,
			...jobTypeProperties,
			...projectProperties,
			...teamMemberProperties,
		],
	};

	methods = {
		listSearch: { searchJobs, searchProjects },
		loadOptions: {
			getCustomJobTypes,
			getJobStatuses,
			getJobTypes,
			getPilots,
			getProjectStatuses,
			getTeamMembers,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const action = ACTIONS[resource]?.[operation];
				if (!action) {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not available for "${resource}"`,
						{ itemIndex },
					);
				}

				const result = await action.call(this, itemIndex);
				returnData.push(
					...this.helpers.constructExecutionMetaData(
						this.helpers.returnJsonArray(result as IDataObject | IDataObject[]),
						{ itemData: { item: itemIndex } },
					),
				);
			} catch (error) {
				if (!this.continueOnFail()) {
					throw error instanceof NodeApiError
						? new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex })
						: new NodeOperationError(this.getNode(), error as Error, { itemIndex });
				}
				returnData.push({
					json: { error: (error as Error).message },
					pairedItem: { item: itemIndex },
				});
			}
		}

		return [returnData];
	}
}
