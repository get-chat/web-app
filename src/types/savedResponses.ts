export interface SavedResponse {
	id: number;
	text: string;
	created_by: number | null;
	timestamp: number;
	// Absent from backends before inbox GC-83
	title?: string | null;
	shortcut?: string | null;
	category?: string | null;
	language?: string | null;
	updated_at?: number | null;
}

export interface FetchSavedResponsesParams {
	limit?: number;
	offset?: number;
}

export interface CreateSavedResponseRequest {
	text: string;
	title?: string | null;
	shortcut?: string | null;
	category?: string | null;
	language?: string | null;
}

// Only what changes; null clears a field
export type UpdateSavedResponseRequest = Partial<CreateSavedResponseRequest>;
