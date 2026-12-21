import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { OverviewEntry } from '@src/types/overview';
import { Tenant } from '@src/types/tenants';

interface InboxesState {
	// The account's inboxes (MT 3.6); one or none means no switcher
	tenants: Tenant[];
	currentTenantId: string | undefined;
	// The multi-number views the account can open (PTSS-588)
	overviews: OverviewEntry[];
	// This tab's all-numbers mode: the client whose numbers' chats the
	// sidebar lists, or none for the inbox's own chats
	allNumbersClientId: string | undefined;
}

const initialState: InboxesState = {
	tenants: [],
	currentTenantId: undefined,
	overviews: [],
	allNumbersClientId: undefined,
};

const inboxesSlice = createSlice({
	name: 'inboxes',
	initialState,
	reducers: {
		setTenants: (
			state,
			action: PayloadAction<{
				tenants: Tenant[];
				currentTenantId: string | undefined;
			}>
		) => {
			state.tenants = action.payload.tenants;
			state.currentTenantId = action.payload.currentTenantId;
		},
		setOverviews: (state, action: PayloadAction<OverviewEntry[]>) => {
			state.overviews = action.payload;
		},
		setAllNumbersClientId: (
			state,
			action: PayloadAction<string | undefined>
		) => {
			state.allNumbersClientId = action.payload;
		},
	},
});

export const { setTenants, setOverviews, setAllNumbersClientId } =
	inboxesSlice.actions;

export default inboxesSlice.reducer;
