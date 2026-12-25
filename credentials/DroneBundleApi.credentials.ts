import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class DroneBundleApi implements ICredentialType {
	name = 'droneBundleApi';

	displayName = 'DroneBundle API';

	icon: Icon = {
		light: 'file:../icons/dronebundle.light.svg',
		dark: 'file:../icons/dronebundle.dark.svg',
	};

	documentationUrl = 'https://dronebundle.com/help/create-an-api-key';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Create one on the API Keys page in DroneBundle. Pick Full Access to create or change anything and to use the trigger.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			required: true,
			default: 'https://api.dronebundle.com',
			description: 'Only change this to use the DroneBundle sandbox',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/v1/job-types',
		},
		rules: [
			{
				type: 'responseCode',
				properties: {
					value: 403,
					message:
						'This key does not work. Check it on the API Keys page in DroneBundle. Keys need the Enterprise plan or the free trial.',
				},
			},
		],
	};
}
