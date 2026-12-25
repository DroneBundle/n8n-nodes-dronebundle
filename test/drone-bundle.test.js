const { describe, it } = require('node:test');
const assert = require('node:assert');

const { DroneBundle } = require('../dist/nodes/DroneBundle/DroneBundle.node');
const {
	searchProjects,
	getJobStatuses,
	getProjectStatuses,
} = require('../dist/nodes/DroneBundle/methods');
const { createFake } = require('./fake-n8n');

const run = async (options) => {
	const fake = createFake(options);
	const [output] = await new DroneBundle().execute.call(fake.context);
	return { ...fake, output };
};

const newJob = {
	resource: 'job',
	operation: 'create',
	addTo: 'newProject',
	name: 'Roof',
	type: 'roof',
	startDate: '2026-04-15T00:00:00',
	jobPattern: 'one_time',
};

const STATUS_REFUSAL = { message: 'status must be one of: draft, not_started' };
const JOBS_ONLY_REFUSAL = {
	message: 'This workspace uses Jobs only, so a project is created together with its job.',
};

describe('creating a job', () => {
	it('adds it to an existing project and lets DroneBundle pick the status', async () => {
		const { output, requests } = await run({
			params: { ...newJob, addTo: 'existingProject', projectId: { mode: 'id', value: 'p 1' } },
			replies: [[201, { id: 'j1' }]],
		});
		assert.deepEqual(output[0].json, { id: 'j1', project_id: 'p 1' });
		assert.equal(requests[0].url, 'https://api.test/v1/projects/p%201/jobs');
		assert.deepEqual(requests[0].body, {
			name: 'Roof',
			type: 'roof',
			start_date: '2026-04-15',
			job_pattern: 'one_time',
		});
	});

	it('needs one request in a workspace with Jobs only and its own statuses', async () => {
		const { output, requests } = await run({
			params: newJob,
			replies: [[201, { id: 'p1', job_id: 'j1' }]],
		});
		assert.deepEqual(output[0].json, { id: 'j1', project_id: 'p1' });
		assert.equal(requests.length, 1);
		assert.equal(requests[0].body.job.name, 'Roof');
	});

	it('sends a project status when the workspace uses the built-in ones', async () => {
		const { output, requests } = await run({
			params: newJob,
			replies: [
				[400, STATUS_REFUSAL],
				[201, { id: 'p1' }],
				[201, { id: 'j1' }],
			],
		});
		assert.deepEqual(output[0].json, { id: 'j1', project_id: 'p1' });
		assert.equal(requests[1].body.status, 'not_started');
		assert.equal(requests[2].url, 'https://api.test/v1/projects/p1/jobs');
		assert.equal(requests[2].body.status, undefined);
	});

	it('gives the new project the status, reason and end date of its job', async () => {
		const { requests } = await run({
			params: {
				...newJob,
				additionalFields: {
					status: 'other',
					other_status_reason: 'Waiting for the client',
					end_date: '2026-04-20T00:00:00',
				},
			},
			replies: [[201, { id: 'p1', job_id: 'j1' }]],
		});
		const { job, ...project } = requests[0].body;
		assert.deepEqual(project, {
			name: 'Roof',
			start_date: '2026-04-15',
			end_date: '2026-04-20',
			status: 'other',
			other_status_reason: 'Waiting for the client',
		});
		assert.equal(job.status, 'other');
		assert.equal(job.end_date, '2026-04-20');
	});

	it('lets DroneBundle pick the project status when only jobs use that status', async () => {
		const { output, requests } = await run({
			params: { ...newJob, additionalFields: { status: 'ready_to_fly' } },
			replies: [
				[400, STATUS_REFUSAL],
				[400, STATUS_REFUSAL],
				[201, { id: 'p1', job_id: 'j1' }],
			],
		});
		assert.deepEqual(output[0].json, { id: 'j1', project_id: 'p1' });
		assert.deepEqual(
			requests.map(({ body }) => [body.status, body.job.status]),
			[
				['ready_to_fly', 'ready_to_fly'],
				[undefined, 'ready_to_fly'],
				['not_started', 'ready_to_fly'],
			],
		);
	});

	it('leaves the end date of the project out when it is the same moment as the start', async () => {
		for (const end of ['2026-04-15T00:00:00', '2026-04-15', '2026-04-15T00:00:00.000Z']) {
			const { requests } = await run({
				params: { ...newJob, additionalFields: { end_date: end } },
				replies: [[201, { id: 'p1', job_id: 'j1' }]],
			});
			assert.equal('end_date' in requests[0].body, false);
			assert.equal(requests[0].body.job.end_date.slice(0, 10), '2026-04-15');
		}
	});

	it('keeps an end later on the same day', async () => {
		const { requests } = await run({
			params: {
				...newJob,
				startDate: '2026-04-15T08:00:00.000Z',
				additionalFields: { end_date: '2026-04-15T17:00:00.000Z' },
			},
			replies: [[201, { id: 'p1', job_id: 'j1' }]],
		});
		assert.equal(requests[0].body.end_date, '2026-04-15T17:00:00.000Z');
	});

	it('removes the new project when the job is refused', async () => {
		const fake = createFake({
			params: newJob,
			replies: [
				[201, { id: 'p1' }],
				[400, { message: 'type is required' }],
				[204, ''],
			],
		});
		await assert.rejects(new DroneBundle().execute.call(fake.context), /type is required/);
		assert.equal(fake.requests[2].method, 'DELETE');
		assert.equal(fake.requests[2].url, 'https://api.test/v1/projects/p1');
	});

	it('names the job status when a workspace with Jobs only refuses it', async () => {
		const fake = createFake({
			params: { ...newJob, additionalFields: { status: 'wrong' } },
			replies: [
				[400, STATUS_REFUSAL],
				[400, STATUS_REFUSAL],
				[400, { message: 'status must be one of: scheduled, done' }],
			],
		});
		await assert.rejects(new DroneBundle().execute.call(fake.context), /job status "wrong"/);
	});

	it('sends the repeat settings only for recurring jobs', async () => {
		const { requests } = await run({
			params: {
				...newJob,
				jobPattern: 'recurring',
				frequency: 'weekly',
				weekdays: [1, 0],
				repeatOptions: { recurring_interval: 2 },
			},
			replies: [[201, { id: 'p1', job_id: 'j1' }]],
		});
		const { job } = requests[0].body;
		assert.equal(job.recurring_frequency, 'weekly');
		assert.equal(job.recurring_interval, 2);
		assert.deepEqual(job.selected_days_of_week, [1, 0]);
	});
});

describe('creating a project', () => {
	it('explains what to do in a workspace with Jobs only', async () => {
		const fake = createFake({
			params: { resource: 'project', operation: 'create', name: 'A', startDate: '2026-04-15' },
			replies: [
				[400, STATUS_REFUSAL],
				[400, JOBS_ONLY_REFUSAL],
			],
		});
		await assert.rejects(new DroneBundle().execute.call(fake.context), (error) => {
			assert.match(error.message, /uses Jobs only/);
			assert.match(error.description, /New Project With the Same Name/);
			return true;
		});
	});
});

describe('reading lists', () => {
	const project = (id) => ({ id, name: id, status: 'planned', created_by: { id: 'u' } });

	it('follows pages until the limit', async () => {
		const { output, requests } = await run({
			params: { resource: 'project', operation: 'getAll', returnAll: false, limit: 3 },
			replies: [
				[200, { projects: [project('a'), project('b')], cursor: 'next' }],
				[200, { projects: [project('c'), project('d')], cursor: 'more' }],
			],
		});
		assert.deepEqual(
			output.map(({ json }) => json.id),
			['a', 'b', 'c'],
		);
		assert.equal(requests[1].qs.cursor, 'next');
		assert.equal(output[0].json.created_by, undefined);
		assert.deepEqual(output[0].pairedItem, { item: 0 });
	});

	it('keeps going over empty pages', async () => {
		const { output } = await run({
			params: { resource: 'job', operation: 'getAll', returnAll: true, simplify: false },
			replies: [
				[200, { jobs: [], cursor: 'next' }],
				[200, { jobs: [{ id: 'j1' }], cursor: null }],
			],
		});
		assert.deepEqual(
			output.map(({ json }) => json.id),
			['j1'],
		);
	});

	it('leaves out completed jobs of one project, also with own statuses', async () => {
		const { output, requests } = await run({
			params: {
				resource: 'job',
				operation: 'getAll',
				returnAll: true,
				filters: { excludeCompleted: true, projectId: { mode: 'list', value: 'p1' } },
			},
			replies: [
				[
					200,
					{
						jobs: [
							{ id: 'a', status: 'completed' },
							{ id: 'b', status: 'signed_off', completed_at: 5 },
							{ id: 'c', status: 'scheduled', completed_at: null },
						],
						cursor: null,
					},
				],
			],
		});
		assert.equal(requests[0].url, 'https://api.test/v1/projects/p1/jobs');
		assert.deepEqual(
			output.map(({ json }) => json.id),
			['c'],
		);
	});
});

describe('errors', () => {
	it('asks for a field when there is nothing to update', async () => {
		const fake = createFake({
			params: { resource: 'project', operation: 'update', projectId: 'p1' },
		});
		await assert.rejects(new DroneBundle().execute.call(fake.context), /nothing to update/);
		assert.equal(fake.requests.length, 0);
	});

	const params = { resource: 'project', operation: 'delete', projectId: 'p1' };

	it('shows what DroneBundle said and how to fix a read-only key', async () => {
		const fake = createFake({
			params,
			replies: [[403, { message: 'API key has read-only access', code_name: 'read_only_access' }]],
		});
		await assert.rejects(new DroneBundle().execute.call(fake.context), (error) => {
			assert.equal(error.message, 'API key has read-only access');
			assert.equal(error.httpCode, '403');
			assert.match(error.description, /Full Access/);
			return true;
		});
	});

	it('goes on with the next item when asked to', async () => {
		const { output } = await run({
			params,
			items: [{ json: {} }, { json: {} }],
			continueOnFail: true,
			replies: [
				[404, { message: 'Project not found' }],
				[204, ''],
			],
		});
		assert.deepEqual(output, [
			{ json: { error: 'Project not found' }, pairedItem: { item: 0 } },
			{ json: { deleted: true }, pairedItem: { item: 1 } },
		]);
	});
});

describe('checking airspace', () => {
	it('works without a key and always asks the live service', async () => {
		const { output, requests } = await run({
			params: { resource: 'airspace', operation: 'check', mode: 'place', place: 'Bern' },
			replies: [
				[
					200,
					{
						location: { place: 'Bern' },
						verdict: { level: 'clear', headline: 'Clear', maxAltitudeM: 120 },
						zones: [{ name: 'Zone A' }],
						map: 'https://dronebundle.com/drone-airspace-map',
						notice: 'Planning aid',
					},
				],
			],
		});
		assert.equal(requests[0].credential, undefined);
		assert.equal(requests[0].url, 'https://api.dronebundle.com/v1/airspace/check');
		assert.equal(output[0].json.level, 'clear');
		assert.deepEqual(output[0].json.zones, ['Zone A']);
	});
});

describe('lists to pick from', () => {
	it('searches later pages by name', async () => {
		const { context } = createFake({
			replies: [
				[200, { projects: [{ id: '1', name: 'Bridge' }], cursor: 'next' }],
				[200, { projects: [{ id: '2', name: 'North Tower' }], cursor: null }],
			],
		});
		assert.deepEqual(await searchProjects.call(context, 'tower'), {
			results: [{ name: 'North Tower', value: '2' }],
			paginationToken: undefined,
		});
	});

	const OWN = {
		uses_custom_pipeline: true,
		statuses: [
			{ key: 'lead_in', label: 'Lead in', is_completed: false },
			{ key: 'completed', label: 'Signed off', is_completed: true },
		],
	};
	const BUILT_IN = {
		uses_custom_pipeline: false,
		statuses: [{ key: 'planned', label: 'Booked', is_completed: false }],
	};
	const listStatuses = async (list, operation, body) => {
		const { context, requests } = createFake({ params: { operation }, replies: [[200, body]] });
		const statuses = await list.call(context);
		assert.equal(requests[0].url, 'https://api.test/v1/statuses');
		return statuses;
	};

	it('offers only the statuses the workspace accepts for a new job or project', async () => {
		const body = { projects: BUILT_IN, jobs: OWN };
		assert.deepEqual(await listStatuses(getJobStatuses, 'create', body), [
			{ name: 'Lead in', value: 'lead_in' },
			{ name: 'Signed off', value: 'completed' },
		]);
		assert.deepEqual(await listStatuses(getProjectStatuses, 'create', body), [
			{ name: 'Booked', value: 'planned' },
		]);
	});

	it('adds the built-in statuses of older items when they can be updated', async () => {
		const body = { projects: OWN, jobs: BUILT_IN };
		const projects = await listStatuses(getProjectStatuses, 'update', body);
		assert.equal(projects.length, 12);
		assert.deepEqual(projects[2], { name: 'Draft (Older Projects)', value: 'draft' });
		assert.equal(projects.filter(({ value }) => value === 'completed').length, 1);
		assert.deepEqual(await listStatuses(getJobStatuses, 'update', body), [
			{ name: 'Booked', value: 'planned' },
		]);
	});

	it('uses the statuses in use when DroneBundle does not have the list yet', async () => {
		const { context } = createFake({
			replies: [
				[403, { message: 'Missing Authentication Token' }],
				[
					200,
					{
						jobs: [
							{ status: 'ready_to_fly', uses_custom_pipeline: true },
							{ status: 'completed', uses_custom_pipeline: false },
						],
					},
				],
			],
		});
		const statuses = await getJobStatuses.call(context);
		assert.deepEqual(statuses[0], { name: 'Ready To Fly', value: 'ready_to_fly' });
		assert.equal(statuses.length, 12);
	});
});
