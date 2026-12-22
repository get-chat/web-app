const firstText = (value: unknown): string | undefined => {
	const first = Array.isArray(value) ? value[0] : value;
	return typeof first === 'string' && first.length > 0 ? first : undefined;
};

/**
 * The body of an API error. `POST /messages/` hands its message gateway's
 * refusal on as text, so it arrives as a JSON string of the body
 * (`"{\"reason\": …}"`) and is decoded here. Undefined for anything that is
 * not an object, such as plain text or a proxy's HTML page.
 */
export const getErrorBody = (error: any): Record<string, any> | undefined => {
	let data: unknown = error?.response?.data;
	if (typeof data === 'string') {
		try {
			data = JSON.parse(data);
		} catch {
			return undefined;
		}
	}
	return typeof data === 'object' && data !== null ? data : undefined;
};

/** Why the API refused a request: its `reason`, else its `detail`, if any */
export const getErrorReason = (error: any): string | undefined => {
	const body = getErrorBody(error);
	return firstText(body?.reason) ?? firstText(body?.detail);
};
