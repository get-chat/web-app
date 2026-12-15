// The web app's live socket, opened by Main. Kept here so that the composer
// can tell the chat's other readers that the user is typing (GC-80) without
// the socket being passed down through every component.

interface SendingSocket {
	readyState: number;
	send: (data: string) => void;
}

const OPEN = 1;

// The server forwards one composing message per socket every 2 s and drops
// the rest: no point sending more
export const COMPOSING_SEND_INTERVAL_MS = 2500;

let activeSocket: SendingSocket | null = null;
let lastComposing: { waId: string; at: number } | undefined;

export const setLiveSocket = (socket: SendingSocket | null) => {
	activeSocket = socket;
	lastComposing = undefined;
};

/**
 * Tells the chat's other readers that the user is typing a reply in it, at
 * most every COMPOSING_SEND_INTERVAL_MS per chat. Returns whether it was sent.
 */
export const sendComposing = (waId: string | undefined, now = Date.now()) => {
	if (!waId || !activeSocket || activeSocket.readyState !== OPEN) return false;
	if (
		lastComposing &&
		lastComposing.waId === waId &&
		now - lastComposing.at < COMPOSING_SEND_INTERVAL_MS
	) {
		return false;
	}
	try {
		activeSocket.send(JSON.stringify({ type: 'composing', wa_id: waId }));
	} catch (error) {
		console.error(error);
		return false;
	}
	lastComposing = { waId, at: now };
	return true;
};
