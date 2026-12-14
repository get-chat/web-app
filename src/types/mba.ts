// Whether Meta Business Agent (MBA) is live on this inbox's number
export interface MBAStatus {
	// Whether to show the MBA controls
	live: boolean;
	// What 360dialog reported about the agent's settings
	state: 'live' | 'off' | 'not_set_up' | 'not_eligible' | 'unknown';
	ai_audience?: string | null;
	// Where `live` comes from: the agent's settings, or its recent messages
	// when 360dialog could not be asked
	source?: 'settings' | 'recent_traffic';
}
