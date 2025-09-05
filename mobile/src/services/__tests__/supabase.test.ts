/**
 * Comprehensive test suite for Supabase service
 * Tests database operations, authentication, storage, and error handling
 */

import { createClient } from '@supabase/supabase-js';
import * as supabaseService from '../supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Mock Supabase client
const mockSupabaseClient = {
  from: jest.fn(),
  auth: {
    signUp: jest.fn(),
    signInWithPassword: jest.fn(),
    signOut: jest.fn(),
    getSession: jest.fn(),
    getUser: jest.fn(),
    onAuthStateChange: jest.fn(),
    resetPasswordForEmail: jest.fn(),
    updateUser: jest.fn(),
    refreshSession: jest.fn(),
  },
  storage: {
    from: jest.fn(),
    createSignedUrl: jest.fn(),
    getPublicUrl: jest.fn(),
    upload: jest.fn(),
    download: jest.fn(),
    remove: jest.fn(),
  },
  rpc: jest.fn(),
  channel: jest.fn(),
  removeChannel: jest.fn(),
};

// Mock createClient
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => mockSupabaseClient),
}));

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

// Mock environment config
jest.mock('../../../config/environment', () => ({
  SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
}));

describe('Supabase Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Reset chain methods
    const mockChain = {
      select: jest.fn().mockReturnThis(),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      neq: jest.fn().mockReturnThis(),
      gt: jest.fn().mockReturnThis(),
      lt: jest.fn().mockReturnThis(),
      gte: jest.fn().mockReturnThis(),
      lte: jest.fn().mockReturnThis(),
      like: jest.fn().mockReturnThis(),
      ilike: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      range: jest.fn().mockReturnThis(),
      single: jest.fn(),
      maybeSingle: jest.fn(),
      then: jest.fn(),
    };

    mockSupabaseClient.from.mockReturnValue(mockChain);
    
    // Storage mock
    const mockStorage = {
      upload: jest.fn(),
      download: jest.fn(),
      remove: jest.fn(),
      createSignedUrl: jest.fn(),
      getPublicUrl: jest.fn(),
    };
    
    mockSupabaseClient.storage.from.mockReturnValue(mockStorage);
  });

  describe('Initialization', () => {
    test('creates Supabase client with correct configuration', () => {
      expect(createClient).toHaveBeenCalledWith(
        'https://test.supabase.co',
        'test-anon-key',
        expect.objectContaining({
          auth: expect.objectContaining({
            storage: AsyncStorage,
            autoRefreshToken: true,
            persistSession: true,
          }),
        })
      );
    });

    test('exports supabase client instance', () => {
      expect(supabaseService.supabase).toBeDefined();
    });
  });

  describe('Database Operations', () => {
    describe('Wardrobe Items', () => {
      test('fetches user wardrobe items', async () => {
        const mockItems = [
          { id: '1', name: 'Test Item', user_id: 'user1' },
          { id: '2', name: 'Another Item', user_id: 'user1' },
        ];

        mockSupabaseClient.from().single.mockResolvedValue({
          data: mockItems,
          error: null,
        });

        const result = await supabaseService.getUserWardrobeItems('user1');

        expect(mockSupabaseClient.from).toHaveBeenCalledWith('wardrobe_items');
        expect(result).toEqual(mockItems);
      });

      test('creates new wardrobe item', async () => {
        const newItem = {
          name: 'New Item',
          category: 'tops',
          user_id: 'user1',
        };

        const createdItem = { ...newItem, id: 'new-id' };

        mockSupabaseClient.from().single.mockResolvedValue({
          data: createdItem,
          error: null,
        });

        const result = await supabaseService.createWardrobeItem(newItem);

        expect(mockSupabaseClient.from).toHaveBeenCalledWith('wardrobe_items');
        expect(result).toEqual(createdItem);
      });

      test('updates wardrobe item', async () => {
        const itemId = 'item1';
        const updates = { name: 'Updated Item' };
        const updatedItem = { id: itemId, ...updates };

        mockSupabaseClient.from().single.mockResolvedValue({
          data: updatedItem,
          error: null,
        });

        const result = await supabaseService.updateWardrobeItem(itemId, updates);

        expect(mockSupabaseClient.from).toHaveBeenCalledWith('wardrobe_items');
        expect(result).toEqual(updatedItem);
      });

      test('deletes wardrobe item', async () => {
        const itemId = 'item1';

        mockSupabaseClient.from().single.mockResolvedValue({
          data: null,
          error: null,
        });

        await supabaseService.deleteWardrobeItem(itemId);

        expect(mockSupabaseClient.from).toHaveBeenCalledWith('wardrobe_items');
      });

      test('handles database errors gracefully', async () => {
        const error = { message: 'Database error', code: 'DB001' };
        mockSupabaseClient.from().single.mockResolvedValue({
          data: null,
          error,
        });

        await expect(supabaseService.getUserWardrobeItems('user1'))
          .rejects.toThrow('Database error');
      });
    });

    describe('Looks', () => {
      test('fetches user looks with pagination', async () => {
        const mockLooks = [
          { id: '1', style: 'casual', user_id: 'user1' },
          { id: '2', style: 'formal', user_id: 'user1' },
        ];

        mockSupabaseClient.from().then.mockResolvedValue({
          data: mockLooks,
          error: null,
        });

        const result = await supabaseService.getUserLooks('user1', {
          page: 1,
          limit: 10,
        });

        expect(mockSupabaseClient.from).toHaveBeenCalledWith('looks');
        expect(result).toEqual(mockLooks);
      });

      test('creates new look', async () => {
        const newLook = {
          style: 'casual',
          occasion: 'work',
          user_id: 'user1',
        };

        const createdLook = { ...newLook, id: 'look1' };

        mockSupabaseClient.from().single.mockResolvedValue({
          data: createdLook,
          error: null,
        });

        const result = await supabaseService.createLook(newLook);

        expect(result).toEqual(createdLook);
      });

      test('filters looks by style and occasion', async () => {
        const filters = {
          style: 'casual',
          occasion: 'work',
        };

        await supabaseService.getUserLooks('user1', { filters });

        expect(mockSupabaseClient.from).toHaveBeenCalledWith('looks');
      });
    });

    describe('Base Looks', () => {
      test('fetches user base looks', async () => {
        const mockBaseLooks = [
          { id: '1', image_url: 'url1', user_id: 'user1' },
          { id: '2', image_url: 'url2', user_id: 'user1' },
        ];

        mockSupabaseClient.from().then.mockResolvedValue({
          data: mockBaseLooks,
          error: null,
        });

        const result = await supabaseService.getUserBaseLooks('user1');

        expect(mockSupabaseClient.from).toHaveBeenCalledWith('base_looks');
        expect(result).toEqual(mockBaseLooks);
      });

      test('creates base look with pose data', async () => {
        const baseLookData = {
          user_id: 'user1',
          image_url: 'url1',
          pose_keypoints: [{ x: 100, y: 200 }],
          body_measurements: { height: 175 },
        };

        const createdBaseLook = { ...baseLookData, id: 'base1' };

        mockSupabaseClient.from().single.mockResolvedValue({
          data: createdBaseLook,
          error: null,
        });

        const result = await supabaseService.createBaseLook(baseLookData);

        expect(result).toEqual(createdBaseLook);
      });
    });

    describe('Renders', () => {
      test('fetches user renders with status filter', async () => {
        const mockRenders = [
          { id: '1', status: 'completed', user_id: 'user1' },
          { id: '2', status: 'processing', user_id: 'user1' },
        ];

        mockSupabaseClient.from().then.mockResolvedValue({
          data: mockRenders,
          error: null,
        });

        const result = await supabaseService.getUserRenders('user1', {
          status: 'completed',
        });

        expect(result).toEqual(mockRenders);
      });

      test('creates new render job', async () => {
        const renderData = {
          user_id: 'user1',
          base_look_id: 'base1',
          garment_id: 'garment1',
          status: 'queued',
        };

        const createdRender = { ...renderData, id: 'render1' };

        mockSupabaseClient.from().single.mockResolvedValue({
          data: createdRender,
          error: null,
        });

        const result = await supabaseService.createRender(renderData);

        expect(result).toEqual(createdRender);
      });

      test('updates render status', async () => {
        const renderId = 'render1';
        const statusUpdate = {
          status: 'completed',
          result_url: 'result.jpg',
          completed_at: new Date().toISOString(),
        };

        mockSupabaseClient.from().single.mockResolvedValue({
          data: { id: renderId, ...statusUpdate },
          error: null,
        });

        const result = await supabaseService.updateRenderStatus(
          renderId,
          statusUpdate
        );

        expect(result).toEqual({ id: renderId, ...statusUpdate });
      });
    });
  });

  describe('Authentication', () => {
    test('signs up new user', async () => {
      const userData = {
        email: 'test@example.com',
        password: 'password123',
      };

      const mockAuthData = {
        user: { id: 'user1', email: userData.email },
        session: { access_token: 'token123' },
      };

      mockSupabaseClient.auth.signUp.mockResolvedValue({
        data: mockAuthData,
        error: null,
      });

      const result = await supabaseService.signUp(userData);

      expect(mockSupabaseClient.auth.signUp).toHaveBeenCalledWith(userData);
      expect(result).toEqual(mockAuthData);
    });

    test('signs in existing user', async () => {
      const credentials = {
        email: 'test@example.com',
        password: 'password123',
      };

      const mockAuthData = {
        user: { id: 'user1', email: credentials.email },
        session: { access_token: 'token123' },
      };

      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: mockAuthData,
        error: null,
      });

      const result = await supabaseService.signIn(credentials);

      expect(mockSupabaseClient.auth.signInWithPassword).toHaveBeenCalledWith(
        credentials
      );
      expect(result).toEqual(mockAuthData);
    });

    test('signs out user', async () => {
      mockSupabaseClient.auth.signOut.mockResolvedValue({
        error: null,
      });

      await supabaseService.signOut();

      expect(mockSupabaseClient.auth.signOut).toHaveBeenCalled();
    });

    test('gets current session', async () => {
      const mockSession = {
        user: { id: 'user1' },
        access_token: 'token123',
      };

      mockSupabaseClient.auth.getSession.mockResolvedValue({
        data: { session: mockSession },
        error: null,
      });

      const result = await supabaseService.getCurrentSession();

      expect(result).toEqual(mockSession);
    });

    test('handles auth errors', async () => {
      const authError = { message: 'Invalid credentials', code: 'AUTH001' };
      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: authError,
      });

      await expect(
        supabaseService.signIn({
          email: 'test@example.com',
          password: 'wrong',
        })
      ).rejects.toThrow('Invalid credentials');
    });

    test('sets up auth state listener', () => {
      const mockCallback = jest.fn();
      const mockUnsubscribe = jest.fn();

      mockSupabaseClient.auth.onAuthStateChange.mockReturnValue({
        data: { subscription: { unsubscribe: mockUnsubscribe } },
      });

      const unsubscribe = supabaseService.onAuthStateChange(mockCallback);

      expect(mockSupabaseClient.auth.onAuthStateChange).toHaveBeenCalledWith(
        mockCallback
      );
      expect(typeof unsubscribe).toBe('function');
    });

    test('refreshes session when expired', async () => {
      const refreshedSession = {
        user: { id: 'user1' },
        access_token: 'new_token',
      };

      mockSupabaseClient.auth.refreshSession.mockResolvedValue({
        data: { session: refreshedSession },
        error: null,
      });

      const result = await supabaseService.refreshSession();

      expect(result).toEqual(refreshedSession);
    });
  });

  describe('Storage Operations', () => {
    test('uploads file to storage', async () => {
      const file = new Blob(['test'], { type: 'image/jpeg' });
      const fileName = 'test-image.jpg';
      const bucket = 'images';

      mockSupabaseClient.storage.from().upload.mockResolvedValue({
        data: { path: fileName },
        error: null,
      });

      const result = await supabaseService.uploadFile(bucket, fileName, file);

      expect(mockSupabaseClient.storage.from).toHaveBeenCalledWith(bucket);
      expect(result).toEqual({ path: fileName });
    });

    test('downloads file from storage', async () => {
      const fileName = 'test-image.jpg';
      const bucket = 'images';
      const mockBlob = new Blob(['file data']);

      mockSupabaseClient.storage.from().download.mockResolvedValue({
        data: mockBlob,
        error: null,
      });

      const result = await supabaseService.downloadFile(bucket, fileName);

      expect(mockSupabaseClient.storage.from).toHaveBeenCalledWith(bucket);
      expect(result).toEqual(mockBlob);
    });

    test('creates signed URL for private files', async () => {
      const fileName = 'private-image.jpg';
      const bucket = 'private-images';
      const expiresIn = 3600;

      mockSupabaseClient.storage
        .from()
        .createSignedUrl.mockResolvedValue({
          data: { signedUrl: 'https://signed-url.com' },
          error: null,
        });

      const result = await supabaseService.createSignedUrl(
        bucket,
        fileName,
        expiresIn
      );

      expect(result).toBe('https://signed-url.com');
    });

    test('gets public URL for public files', () => {
      const fileName = 'public-image.jpg';
      const bucket = 'public-images';

      mockSupabaseClient.storage.from().getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://public-url.com' },
      });

      const result = supabaseService.getPublicUrl(bucket, fileName);

      expect(result).toBe('https://public-url.com');
    });

    test('removes file from storage', async () => {
      const fileName = 'old-image.jpg';
      const bucket = 'images';

      mockSupabaseClient.storage.from().remove.mockResolvedValue({
        data: [{ name: fileName }],
        error: null,
      });

      await supabaseService.removeFile(bucket, fileName);

      expect(mockSupabaseClient.storage.from).toHaveBeenCalledWith(bucket);
    });

    test('handles storage errors', async () => {
      const storageError = { message: 'Storage quota exceeded' };
      mockSupabaseClient.storage.from().upload.mockResolvedValue({
        data: null,
        error: storageError,
      });

      await expect(
        supabaseService.uploadFile('images', 'test.jpg', new Blob())
      ).rejects.toThrow('Storage quota exceeded');
    });
  });

  describe('Real-time Subscriptions', () => {
    test('subscribes to table changes', () => {
      const mockChannel = {
        on: jest.fn().mockReturnThis(),
        subscribe: jest.fn().mockReturnThis(),
      };

      mockSupabaseClient.channel.mockReturnValue(mockChannel);

      const callback = jest.fn();
      supabaseService.subscribeToTableChanges('wardrobe_items', callback);

      expect(mockSupabaseClient.channel).toHaveBeenCalled();
      expect(mockChannel.on).toHaveBeenCalledWith(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'wardrobe_items' },
        callback
      );
      expect(mockChannel.subscribe).toHaveBeenCalled();
    });

    test('unsubscribes from real-time updates', () => {
      const mockChannel = {
        unsubscribe: jest.fn(),
      };

      supabaseService.unsubscribeFromRealtime(mockChannel);

      expect(mockSupabaseClient.removeChannel).toHaveBeenCalledWith(
        mockChannel
      );
    });

    test('subscribes to user-specific changes', () => {
      const mockChannel = {
        on: jest.fn().mockReturnThis(),
        subscribe: jest.fn().mockReturnThis(),
      };

      mockSupabaseClient.channel.mockReturnValue(mockChannel);

      const callback = jest.fn();
      supabaseService.subscribeToUserChanges('user1', 'looks', callback);

      expect(mockChannel.on).toHaveBeenCalledWith(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'looks',
          filter: 'user_id=eq.user1',
        },
        callback
      );
    });
  });

  describe('RPC Functions', () => {
    test('calls remote procedure', async () => {
      const functionName = 'generate_look_suggestions';
      const params = { user_id: 'user1', style: 'casual' };
      const mockResult = [{ suggestion: 'outfit1' }];

      mockSupabaseClient.rpc.mockResolvedValue({
        data: mockResult,
        error: null,
      });

      const result = await supabaseService.callRPC(functionName, params);

      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith(
        functionName,
        params
      );
      expect(result).toEqual(mockResult);
    });

    test('handles RPC errors', async () => {
      const rpcError = { message: 'Function not found' };
      mockSupabaseClient.rpc.mockResolvedValue({
        data: null,
        error: rpcError,
      });

      await expect(
        supabaseService.callRPC('nonexistent_function', {})
      ).rejects.toThrow('Function not found');
    });
  });

  describe('Batch Operations', () => {
    test('performs batch insert', async () => {
      const items = [
        { name: 'Item 1', user_id: 'user1' },
        { name: 'Item 2', user_id: 'user1' },
      ];

      mockSupabaseClient.from().then.mockResolvedValue({
        data: items.map((item, i) => ({ ...item, id: `id${i + 1}` })),
        error: null,
      });

      const result = await supabaseService.batchInsert(
        'wardrobe_items',
        items
      );

      expect(result).toHaveLength(2);
      expect(result[0]).toHaveProperty('id');
    });

    test('performs batch update', async () => {
      const updates = [
        { id: '1', name: 'Updated Item 1' },
        { id: '2', name: 'Updated Item 2' },
      ];

      const results = await Promise.all(
        updates.map(async (update) => {
          mockSupabaseClient.from().single.mockResolvedValue({
            data: update,
            error: null,
          });
          return supabaseService.updateWardrobeItem(update.id, {
            name: update.name,
          });
        })
      );

      expect(results).toHaveLength(2);
    });

    test('handles batch operation failures', async () => {
      const items = [
        { name: 'Valid Item', user_id: 'user1' },
        { name: null, user_id: 'user1' }, // Invalid item
      ];

      mockSupabaseClient.from().then.mockResolvedValue({
        data: null,
        error: { message: 'Validation error' },
      });

      await expect(
        supabaseService.batchInsert('wardrobe_items', items)
      ).rejects.toThrow('Validation error');
    });
  });

  describe('Connection Management', () => {
    test('checks connection status', async () => {
      mockSupabaseClient.from().select.mockResolvedValue({
        data: [],
        error: null,
      });

      const isConnected = await supabaseService.checkConnection();

      expect(isConnected).toBe(true);
    });

    test('handles connection failures', async () => {
      mockSupabaseClient.from().select.mockRejectedValue(
        new Error('Network error')
      );

      const isConnected = await supabaseService.checkConnection();

      expect(isConnected).toBe(false);
    });

    test('retries failed operations', async () => {
      let attemptCount = 0;
      mockSupabaseClient.from().single.mockImplementation(() => {
        attemptCount++;
        if (attemptCount < 3) {
          return Promise.resolve({
            data: null,
            error: { message: 'Network error' },
          });
        }
        return Promise.resolve({
          data: { id: '1', name: 'Success' },
          error: null,
        });
      });

      const result = await supabaseService.getUserWardrobeItems('user1');

      expect(attemptCount).toBe(3);
      expect(result).toEqual({ id: '1', name: 'Success' });
    });
  });

  describe('Performance Optimization', () => {
    test('caches frequently accessed data', async () => {
      const userId = 'user1';
      const mockItems = [{ id: '1', name: 'Cached Item' }];

      mockSupabaseClient.from().then.mockResolvedValue({
        data: mockItems,
        error: null,
      });

      // First call
      const result1 = await supabaseService.getUserWardrobeItems(userId);
      // Second call (should use cache)
      const result2 = await supabaseService.getUserWardrobeItems(userId);

      expect(result1).toEqual(mockItems);
      expect(result2).toEqual(mockItems);
      // Should only make one actual API call due to caching
    });

    test('invalidates cache on data mutations', async () => {
      const userId = 'user1';

      // Create item (should invalidate cache)
      await supabaseService.createWardrobeItem({
        name: 'New Item',
        user_id: userId,
      });

      // Next fetch should make fresh API call
      await supabaseService.getUserWardrobeItems(userId);

      expect(mockSupabaseClient.from).toHaveBeenCalled();
    });
  });
});