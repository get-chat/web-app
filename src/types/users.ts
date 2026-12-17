import { Group } from '@src/types/groups';

export interface UserProfile {
	role: string;
	is_available: boolean;
	large_avatar: string;
	avatar: string;
	// This user's own maximum of open chats, from which auto-assignment skips
	// them. Null: the default of the inbox applies. The maximum that applies is
	// `effective_max_open_chats` of the user.
	max_open_chats: number | null;
}

export interface UserPermissions {
	can_use_tags: boolean;
	can_read_chats: 'all' | 'group' | 'user' | 'none';
	can_write_to_chats: 'all' | 'group' | 'user' | 'none';
}

export interface User {
	url: string;
	id: number;
	username: string;
	first_name: string;
	last_name: string;
	email: string;
	profile: UserProfile;
	groups: Group[];
	permissions: UserPermissions;
	// Unresolved chats assigned to the user, and the maximum that applies (null:
	// none, or the user availability features are off). Only when asked for,
	// see fetchUsers().
	open_chats?: number;
	effective_max_open_chats?: number | null;
}

export type UserList = {
	[key: string]: User;
};

export interface UpdateUserAvailabilityRequest {
	is_available: boolean;
}

export interface UpdateUserAvailabilityResponse {
	is_available: boolean;
}

export interface UserAvailabilityEvent {
	is_available: boolean;
	user: User;
}

export type UserRole = 'user' | 'admin' | 'app';

export interface UpdateUserRequest {
	profile: {
		// The API requires it with any change of the profile
		role: UserRole;
		max_open_chats?: number | null;
	};
}

export interface CreateUserRequest {
	username: string;
	first_name?: string;
	last_name?: string;
	email?: string;
	profile?: {
		role: UserRole;
	};
}

export interface CreateUserResponse
	extends Pick<
		User,
		'url' | 'id' | 'username' | 'first_name' | 'last_name' | 'email'
	> {
	// Returned only once, right after the user is created
	activation_url: string;
	// False when no address was given, for "app" users, when the inbox has
	// activation e-mails switched off, or when the delivery failed
	activation_email_sent: boolean;
	profile: Partial<UserProfile>;
}

export interface ChangeUserPasswordRequest {
	password: string;
}
