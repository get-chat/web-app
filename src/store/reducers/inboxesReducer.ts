import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Tenant } from '@src/types/tenants';

interface InboxesState {
	// The account's inboxes (MT 3.6); one or none means no switcher
	tenants: Tenant[];
	currentTenantId: string | undefined;
}

const initialState: InboxesState = {
	tenants: [],
	currentTenantId: undefined,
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
	},
});

export const { setTenants } = inboxesSlice.actions;

export default inboxesSlice.reducer;
