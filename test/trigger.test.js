const { describe, it } = require('node:test');
const assert = require('node:assert');
const { createHmac } = require('node:crypto');

const { DroneBundleTrigger } = require('../dist/nodes/DroneBundleTrigger/DroneBundleTrigger.node');
const { createFake } = require('./fake-n8n');

const URL = 'https://n8n.example.com/webhook/1';
const { checkExists, create, delete: remove } = new DroneBundleTrigger().webhookMethods.default;

const setup = (options = {}) => {
	const { url = URL, saved = {}, ...rest } = options;
	const fake = createFake({ params: { events: ['job.created'] }, ...rest });
	Object.assign(fake.staticData, saved);
	fake.context.getNodeWebhookUrl = () => url;
	fake.context.getNodeParameter = () => ['job.created'];
	return fake;
};

const webhook = { id: 'w1', url: URL, status: 'active', event_types: ['job.created'] };
const saved = { webhookId: 'w1', webhookSecret: 's' };

describe('turning the trigger on and off', () => {
	it('creates the webhook and keeps its secret', async () => {
		const { context, requests, staticData } = setup({
			replies: [[201, { id: 'w1', secret: 'dbwhsec_1' }]],
		});
		assert.equal(await create.call(context), true);
		assert.deepEqual(requests[0].body, {
			name: 'n8n: My workflow',
			url: URL,
			event_types: ['job.created'],
		});
		assert.deepEqual(staticData, { webhookId: 'w1', webhookSecret: 'dbwhsec_1' });
	});

	it('explains why a local n8n cannot get events', async () => {
		const { context, requests } = setup({ url: 'http://localhost:5678/webhook/1' });
		await assert.rejects(create.call(context), /public https address/);
		assert.equal(requests.length, 0);
	});

	it('keeps a webhook that still fits', async () => {
		const { context, requests } = setup({ saved, replies: [[200, { webhooks: [webhook] }]] });
		assert.equal(await checkExists.call(context), true);
		assert.equal(requests.length, 1);
	});

	for (const [reason, change, state] of [
		['is paused', { status: 'paused' }, saved],
		['has other events', { event_types: ['job.deleted'] }, saved],
		['lost its secret', {}, {}],
	]) {
		it(`replaces a webhook that ${reason}`, async () => {
			const { context, requests } = setup({
				saved: state,
				replies: [
					[
						200,
						{
							webhooks: [
								{ ...webhook, ...change },
								{ id: 'x', url: 'https://other' },
							],
						},
					],
					[204, ''],
				],
			});
			assert.equal(await checkExists.call(context), false);
			assert.equal(requests.length, 2);
			assert.equal(requests[1].method, 'DELETE');
			assert.match(requests[1].url, /\/v1\/webhooks\/w1$/);
		});
	}

	it('is fine with a webhook that is already gone', async () => {
		const { context, staticData } = setup({
			saved,
			replies: [[404, { message: 'Webhook not found' }]],
		});
		assert.equal(await remove.call(context), true);
		assert.deepEqual(staticData, {});
	});
});

describe('receiving an event', () => {
	const receive = async (signature, body = '{"event":"job.created","data":{"id":"j1"}}') => {
		const { context } = setup({ saved });
		const sent = {};
		context.getRequestObject = () => ({
			rawBody: Buffer.from(body),
			headers: { 'x-dronebundle-signature': signature },
		});
		context.getBodyData = () => JSON.parse(body);
		context.getResponseObject = () => ({
			status: (code) => {
				sent.status = code;
				return { send: () => ({ end: () => undefined }) };
			},
		});
		return { result: await new DroneBundleTrigger().webhook.call(context), sent };
	};
	const sign = (secret) =>
		`sha256=${createHmac('sha256', secret)
			.update('{"event":"job.created","data":{"id":"j1"}}')
			.digest('hex')}`;

	it('starts the workflow when the signature is right', async () => {
		const { result } = await receive(sign('s'));
		assert.deepEqual(result.workflowData, [
			[{ json: { event: 'job.created', data: { id: 'j1' } } }],
		]);
	});

	for (const [name, signature] of [
		['wrong', sign('other')],
		['missing', undefined],
		['cut short', 'sha256=ab'],
	]) {
		it(`refuses a ${name} signature`, async () => {
			const { result, sent } = await receive(signature);
			assert.equal(sent.status, 401);
			assert.deepEqual(result, { noWebhookResponse: true });
		});
	}
});
