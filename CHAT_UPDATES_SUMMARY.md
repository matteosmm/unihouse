# Chat System Updates

## Changes Implemented:

### 1. Chat Service (`src/services/chatService.ts`)
- ✅ Added `getOrCreateChat()` function - ensures only ONE chat exists between two users for a specific item
- ✅ Added `deleteMessage()` function - allows deleting individual messages
- ✅ Existing `deleteChat()` function - allows deleting entire conversations

### 2. Chats List Screen (`src/screens/student/ChatsListScreen.tsx`)
- ✅ Added search bar to filter chats by user name, item title, or message content
- ✅ Added delete button (trash icon) on each chat item
- ✅ Confirmation dialog before deleting a chat
- ✅ Search clears with X button

### 3. Listing Detail Screen (`src/screens/student/ListingDetailScreen.tsx`)
- ✅ Updated to use `getOrCreateChat()` instead of checking then creating
- ✅ Now ensures only one chat exists between buyer and seller for each listing

## Still TODO (if needed):

### ChatScreen - Add delete message option
To add message deletion in ChatScreen:
1. Long-press on message to show delete option
2. Call `deleteMessage(messageId)` from chatService
3. Remove message from local state

### NotificationScreen - Add delete option
To add notification deletion:
1. Add swipe-to-delete or delete button
2. Create `deleteNotification()` function in notification service
3. Call RPC or direct delete on notifications table

### MarketplaceDetailScreen
Update to use `getOrCreateChat()` for marketplace items (similar to ListingDetailScreen)

## How It Works:

**getOrCreateChat():**
```typescript
// Checks if chat exists between buyer and seller for this item
// If exists: returns existing chat
// If not: creates new chat and returns it
const chat = await getOrCreateChat({
  listingId: listing.id,
  buyerId: user.id,
  sellerId: listing.owner_id
});
```

This prevents duplicate chats between the same two users for the same item.

## Testing:
1. Try contacting a seller multiple times - should open same chat
2. Search for chats by name or message
3. Delete a chat - should remove from list
4. Refresh chats list - deleted chats should stay gone
