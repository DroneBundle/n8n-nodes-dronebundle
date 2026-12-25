import { createHmac, timingSafeEqual } from 'node:crypto';

export const isSignedBy = (secret: unknown, rawBody: unknown, signature: unknown): boolean => {
	if (typeof secret !== 'string' || !secret || typeof signature !== 'string') {
		return false;
	}
	if (typeof rawBody !== 'string' && !Buffer.isBuffer(rawBody)) {
		return false;
	}
	const expected = Buffer.from(
		`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
	);
	const received = Buffer.from(signature);
	return expected.length === received.length && timingSafeEqual(expected, received);
};
