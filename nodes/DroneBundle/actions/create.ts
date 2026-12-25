import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { segment } from '../helpers';
import { send, toApiError, type ApiResponse } from '../transport';

const JOBS_ONLY_HINT =
	'This workspace uses Jobs only. Use Job > Create and set Add To to New Project With the Same Name.';

const isJobsOnlyRefusal = ({ body }: ApiResponse) =>
	String(body.message).includes('uses Jobs only');

const isStatusRefusal = ({ statusCode, body }: ApiResponse) =>
	statusCode === 400 && String(body.message).startsWith('status must be one of');

const isSameMoment = (first: unknown, second: unknown) =>
	new Date(String(first)).getTime() === new Date(String(second)).getTime();

const refusal = (context: IExecuteFunctions, response: ApiResponse, itemIndex: number) =>
	toApiError(
		context,
		response,
		itemIndex,
		isJobsOnlyRefusal(response) ? JOBS_ONLY_HINT : undefined,
	);

const postProject = async (
	context: IExecuteFunctions,
	project: IDataObject,
	statuses: Array<string | undefined>,
) => {
	let response: ApiResponse;
	let index = 0;
	do {
		const status = statuses[index];
		response = await send.call(context, 'POST', '/v1/projects', {
			body: { ...project, ...(status && { status }) },
		});
		index += 1;
	} while (index < statuses.length && isStatusRefusal(response));
	return response;
};

export async function createProject(
	this: IExecuteFunctions,
	{ status, ...project }: IDataObject,
	itemIndex: number,
): Promise<IDataObject> {
	const statuses = status ? [String(status)] : [undefined, 'not_started'];
	const response = await postProject(this, project, statuses);
	if (response.statusCode >= 300) {
		throw refusal(this, response, itemIndex);
	}
	return response.body;
}

const postJob = async (context: IExecuteFunctions, projectId: string, job: IDataObject) =>
	await send.call(context, 'POST', `/v1/projects/${segment(projectId)}/jobs`, { body: job });

export async function createJob(
	this: IExecuteFunctions,
	projectId: string,
	job: IDataObject,
	itemIndex: number,
): Promise<IDataObject> {
	const response = await postJob(this, projectId, job);
	if (response.statusCode >= 300) {
		throw refusal(this, response, itemIndex);
	}
	return { id: response.body.id, project_id: projectId };
}

export async function createJobWithProject(
	this: IExecuteFunctions,
	job: IDataObject,
	itemIndex: number,
): Promise<IDataObject> {
	const status = job.status ? String(job.status) : undefined;
	const created = await postProject(
		this,
		{
			name: job.name,
			start_date: job.start_date,
			...(job.end_date && !isSameMoment(job.start_date, job.end_date) && { end_date: job.end_date }),
			...(status === 'other' && { other_status_reason: job.other_status_reason }),
			job,
		},
		[...new Set([status, undefined, 'not_started'])],
	);
	if (status && isStatusRefusal(created)) {
		throw new NodeOperationError(
			this.getNode(),
			`This workspace does not use the job status "${status}"`,
			{
				itemIndex,
				description:
					'Pick another status, or remove the field and DroneBundle uses the first one.',
			},
		);
	}
	if (created.statusCode >= 300) {
		throw refusal(this, created, itemIndex);
	}

	const project = created.body;
	const projectId = String(project.id);
	if (project.job_id) {
		return { id: project.job_id, project_id: projectId };
	}

	const response = await postJob(this, projectId, job);
	if (response.statusCode >= 300) {
		await send.call(this, 'DELETE', `/v1/projects/${segment(projectId)}`);
		throw refusal(this, response, itemIndex);
	}
	return { id: response.body.id, project_id: projectId };
}
