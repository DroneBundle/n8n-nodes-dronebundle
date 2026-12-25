const node = {
	id: '1',
	name: 'DroneBundle',
	type: 'droneBundle',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

const createFake = ({
	params = {},
	items = [{ json: {} }],
	replies = [],
	credentials = {},
	continueOnFail = false,
}) => {
	const requests = [];
	const staticData = {};
	const answer = async (options) => {
		requests.push(options);
		const reply = replies.shift();
		if (!reply) {
			throw new Error(`Unexpected request ${options.method} ${options.url}`);
		}
		return { statusCode: reply[0], body: reply[1] };
	};
	const context = {
		getNode: () => node,
		getInputData: () => items,
		getNodeParameter: (name, index, fallback, options) => {
			const value = params[name] ?? (typeof index === 'number' ? fallback : undefined);
			return options?.extractValue && value?.value !== undefined ? value.value : value;
		},
		getCurrentNodeParameter: (name) => params[name],
		getCredentials: async () => ({ baseUrl: 'https://api.test/', ...credentials }),
		getWorkflowStaticData: () => staticData,
		getWorkflow: () => ({ name: 'My workflow' }),
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequest: answer,
			httpRequestWithAuthentication: async function (type, options) {
				return await answer({ ...options, credential: type });
			},
			returnJsonArray: (data) => (Array.isArray(data) ? data : [data]).map((json) => ({ json })),
			constructExecutionMetaData: (data, { itemData }) =>
				data.map((entry) => ({ ...entry, pairedItem: itemData })),
		},
	};
	return { context, requests, staticData };
};

module.exports = { createFake };
