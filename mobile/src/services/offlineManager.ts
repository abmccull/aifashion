import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { MMKV } from 'react-native-mmkv';
import { useAppStore } from '../store';
import { queryClient, cacheUtils } from '../store/queryClient';

// MMKV instances for different types of offline data
const offlineStorage = new MMKV({
  id: 'offline-storage',
  encryptionKey: 'offline-key'
});

const syncQueue = new MMKV({
  id: 'sync-queue',
  encryptionKey: 'sync-key'
});

const userContent = new MMKV({
  id: 'user-content',
  encryptionKey: 'content-key'
});

// Sync operation types
export enum SyncOperationType {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  UPLOAD = 'UPLOAD'
}

export enum SyncPriority {
  LOW = 1,
  MEDIUM = 2,
  HIGH = 3,
  URGENT = 4
}

export interface SyncOperation {
  id: string;
  type: SyncOperationType;
  endpoint: string;
  data: any;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  priority: SyncPriority;
  timestamp: number;
  retryCount: number;
  maxRetries: number;
  userId?: string;
  metadata?: Record<string, any>;
}

export interface OfflineData {
  id: string;
  type: string;
  data: any;
  timestamp: number;
  synced: boolean;
  lastModified: number;
  version: number;
}

class OfflineManager {
  private isOnline: boolean = true;
  private syncInProgress: boolean = false;
  private syncQueue: SyncOperation[] = [];
  private offlineData: Map<string, OfflineData> = new Map();
  private syncInterval?: NodeJS.Timeout;
  private conflictResolver?: (local: any, remote: any) => any;

  constructor() {
    this.initializeOfflineManager();
    this.setupNetworkListener();
    this.loadPersistedData();
    this.startPeriodicSync();
  }

  private initializeOfflineManager() {
    console.log('Offline Manager initialized');
  }

  private setupNetworkListener() {
    NetInfo.addEventListener((state: NetInfoState) => {
      const wasOffline = !this.isOnline;
      this.isOnline = state.isConnected ?? false;

      // Update app state
      useAppStore.getState().setOfflineMode(!this.isOnline);

      console.log(`Network status changed: ${this.isOnline ? 'Online' : 'Offline'}`);

      // Trigger sync when coming back online
      if (wasOffline && this.isOnline) {
        this.handleReconnection();
      }
    });
  }

  private loadPersistedData() {
    try {
      // Load sync queue
      const queueData = syncQueue.getString('operations');
      if (queueData) {
        this.syncQueue = JSON.parse(queueData);
        console.log(`Loaded ${this.syncQueue.length} pending sync operations`);
      }

      // Load offline data
      const offlineKeys = offlineStorage.getAllKeys();
      for (const key of offlineKeys) {
        const data = offlineStorage.getString(key);
        if (data) {
          const parsedData: OfflineData = JSON.parse(data);
          this.offlineData.set(key, parsedData);
        }
      }

      console.log(`Loaded ${this.offlineData.size} offline data items`);
    } catch (error) {
      console.error('Failed to load persisted offline data:', error);
    }
  }

  private persistSyncQueue() {
    try {
      syncQueue.set('operations', JSON.stringify(this.syncQueue));
    } catch (error) {
      console.error('Failed to persist sync queue:', error);
    }
  }

  private persistOfflineData(key: string, data: OfflineData) {
    try {
      offlineStorage.set(key, JSON.stringify(data));
      this.offlineData.set(key, data);
    } catch (error) {
      console.error('Failed to persist offline data:', error);
    }
  }

  private startPeriodicSync() {
    // Sync every 30 seconds when online
    this.syncInterval = setInterval(() => {
      if (this.isOnline && !this.syncInProgress) {
        this.syncPendingOperations();
      }
    }, 30000);
  }

  private async handleReconnection() {
    console.log('Handling reconnection...');
    
    try {
      // Resume React Query mutations
      await queryClient.resumePausedMutations();
      
      // Invalidate stale queries
      queryClient.invalidateQueries();
      
      // Sync pending operations
      await this.syncPendingOperations();
      
      // Fetch latest data
      await this.fetchLatestData();
      
      console.log('Reconnection handling completed');
    } catch (error) {
      console.error('Error during reconnection handling:', error);
    }
  }

  // Public API methods

  /**
   * Add operation to sync queue
   */
  public addToSyncQueue(operation: Omit<SyncOperation, 'id' | 'timestamp' | 'retryCount'>): string {
    const syncOp: SyncOperation = {
      id: this.generateId(),
      timestamp: Date.now(),
      retryCount: 0,
      ...operation
    };

    this.syncQueue.push(syncOp);
    this.sortSyncQueue();
    this.persistSyncQueue();

    console.log(`Added sync operation: ${syncOp.type} ${syncOp.endpoint}`);

    // Try to sync immediately if online
    if (this.isOnline && !this.syncInProgress) {
      this.syncPendingOperations();
    }

    return syncOp.id;
  }

  /**
   * Store data for offline access
   */
  public storeOfflineData(key: string, type: string, data: any): void {
    const offlineItem: OfflineData = {
      id: key,
      type,
      data,
      timestamp: Date.now(),
      synced: false,
      lastModified: Date.now(),
      version: 1
    };

    this.persistOfflineData(key, offlineItem);
    console.log(`Stored offline data: ${key} (${type})`);
  }

  /**
   * Get offline data
   */
  public getOfflineData(key: string): OfflineData | null {
    return this.offlineData.get(key) || null;
  }

  /**
   * Get all offline data of a specific type
   */
  public getOfflineDataByType(type: string): OfflineData[] {
    return Array.from(this.offlineData.values()).filter(item => item.type === type);
  }

  /**
   * Update offline data
   */
  public updateOfflineData(key: string, updates: Partial<any>): boolean {
    const existing = this.offlineData.get(key);
    if (!existing) return false;

    const updated: OfflineData = {
      ...existing,
      data: { ...existing.data, ...updates },
      lastModified: Date.now(),
      version: existing.version + 1,
      synced: false
    };

    this.persistOfflineData(key, updated);
    console.log(`Updated offline data: ${key}`);
    return true;
  }

  /**
   * Delete offline data
   */
  public deleteOfflineData(key: string): boolean {
    const exists = this.offlineData.has(key);
    if (exists) {
      this.offlineData.delete(key);
      offlineStorage.delete(key);
      console.log(`Deleted offline data: ${key}`);
    }
    return exists;
  }

  /**
   * Check if device is online
   */
  public isDeviceOnline(): boolean {
    return this.isOnline;
  }

  /**
   * Get sync queue status
   */
  public getSyncQueueStatus() {
    return {
      pending: this.syncQueue.length,
      inProgress: this.syncInProgress,
      byPriority: {
        urgent: this.syncQueue.filter(op => op.priority === SyncPriority.URGENT).length,
        high: this.syncQueue.filter(op => op.priority === SyncPriority.HIGH).length,
        medium: this.syncQueue.filter(op => op.priority === SyncPriority.MEDIUM).length,
        low: this.syncQueue.filter(op => op.priority === SyncPriority.LOW).length,
      }
    };
  }

  /**
   * Force sync all pending operations
   */
  public async forceSyncAll(): Promise<void> {
    if (!this.isOnline) {
      throw new Error('Cannot sync while offline');
    }

    return this.syncPendingOperations();
  }

  /**
   * Clear all offline data
   */
  public clearAllOfflineData(): void {
    this.offlineData.clear();
    offlineStorage.clearAll();
    this.syncQueue = [];
    this.persistSyncQueue();
    console.log('Cleared all offline data');
  }

  /**
   * Set conflict resolution strategy
   */
  public setConflictResolver(resolver: (local: any, remote: any) => any): void {
    this.conflictResolver = resolver;
  }

  // Private helper methods

  private sortSyncQueue() {
    this.syncQueue.sort((a, b) => {
      // Sort by priority first, then by timestamp
      if (a.priority !== b.priority) {
        return b.priority - a.priority; // Higher priority first
      }
      return a.timestamp - b.timestamp; // Older operations first
    });
  }

  private async syncPendingOperations(): Promise<void> {
    if (!this.isOnline || this.syncInProgress || this.syncQueue.length === 0) {
      return;
    }

    this.syncInProgress = true;
    console.log(`Starting sync of ${this.syncQueue.length} operations`);

    const operationsToSync = [...this.syncQueue];
    const failedOperations: SyncOperation[] = [];

    for (const operation of operationsToSync) {
      try {
        await this.executeSync(operation);
        console.log(`Synced operation: ${operation.id}`);
        
        // Remove from queue
        this.syncQueue = this.syncQueue.filter(op => op.id !== operation.id);
      } catch (error) {
        console.error(`Failed to sync operation ${operation.id}:`, error);
        
        operation.retryCount++;
        if (operation.retryCount < operation.maxRetries) {
          failedOperations.push(operation);
        } else {
          console.error(`Max retries exceeded for operation ${operation.id}, removing from queue`);
          this.syncQueue = this.syncQueue.filter(op => op.id !== operation.id);
        }
      }
    }

    // Update queue with failed operations
    this.syncQueue = [...failedOperations, ...this.syncQueue];
    this.persistSyncQueue();

    this.syncInProgress = false;
    console.log(`Sync completed. ${failedOperations.length} operations failed`);
  }

  private async executeSync(operation: SyncOperation): Promise<void> {
    const { apiClient } = await import('./apiClient');

    try {
      let response;
      
      switch (operation.method) {
        case 'GET':
          response = await apiClient.get(operation.endpoint);
          break;
        case 'POST':
          response = await apiClient.post(operation.endpoint, operation.data);
          break;
        case 'PUT':
          response = await apiClient.put(operation.endpoint, operation.data);
          break;
        case 'DELETE':
          response = await apiClient.delete(operation.endpoint);
          break;
        default:
          throw new Error(`Unsupported method: ${operation.method}`);
      }

      // Handle successful sync
      if (operation.metadata?.offlineDataKey) {
        this.markAsSynced(operation.metadata.offlineDataKey);
      }

      return response.data;
    } catch (error: any) {
      // Handle sync conflicts
      if (error.status === 409 && this.conflictResolver) {
        const resolved = this.conflictResolver(operation.data, error.data);
        return this.executeSync({ ...operation, data: resolved });
      }
      
      throw error;
    }
  }

  private markAsSynced(key: string): void {
    const data = this.offlineData.get(key);
    if (data) {
      const updated = { ...data, synced: true };
      this.persistOfflineData(key, updated);
    }
  }

  private async fetchLatestData(): Promise<void> {
    const { user } = useAppStore.getState();
    if (!user) return;

    try {
      // Prefetch essential data
      await cacheUtils.prefetchEssentials(user.id);
      console.log('Latest data fetched successfully');
    } catch (error) {
      console.error('Failed to fetch latest data:', error);
    }
  }

  private generateId(): string {
    return `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Cleanup
  public destroy(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    console.log('Offline Manager destroyed');
  }
}

// Export singleton instance
export const offlineManager = new OfflineManager();

// React hooks for offline functionality
export const useOfflineManager = () => {
  const isOffline = useAppStore(state => state.isOffline);
  
  return {
    isOffline,
    isOnline: !isOffline,
    addToSyncQueue: offlineManager.addToSyncQueue.bind(offlineManager),
    storeOfflineData: offlineManager.storeOfflineData.bind(offlineManager),
    getOfflineData: offlineManager.getOfflineData.bind(offlineManager),
    updateOfflineData: offlineManager.updateOfflineData.bind(offlineManager),
    deleteOfflineData: offlineManager.deleteOfflineData.bind(offlineManager),
    forceSyncAll: offlineManager.forceSyncAll.bind(offlineManager),
    getSyncQueueStatus: offlineManager.getSyncQueueStatus.bind(offlineManager),
    clearAllOfflineData: offlineManager.clearAllOfflineData.bind(offlineManager)
  };
};

// Higher-order component for offline-first data fetching
export const withOfflineFirst = <T,>(
  key: string,
  fetcher: () => Promise<T>,
  options?: {
    staleTime?: number;
    syncOnMount?: boolean;
  }
) => {
  return async (): Promise<T> => {
    const { staleTime = 5 * 60 * 1000, syncOnMount = true } = options || {};
    
    // Try to get cached data first
    const cachedData = offlineManager.getOfflineData(key);
    
    // If offline, return cached data if available
    if (!offlineManager.isDeviceOnline()) {
      if (cachedData) {
        console.log(`Returning cached data for ${key} (offline)`);
        return cachedData.data;
      } else {
        throw new Error('No cached data available while offline');
      }
    }
    
    // If online, check if cached data is still fresh
    if (cachedData && (Date.now() - cachedData.timestamp) < staleTime) {
      console.log(`Returning fresh cached data for ${key}`);
      if (syncOnMount) {
        // Fetch in background to update cache
        fetcher().then(data => {
          offlineManager.storeOfflineData(key, 'api-cache', data);
        }).catch(console.error);
      }
      return cachedData.data;
    }
    
    // Fetch fresh data
    try {
      const data = await fetcher();
      offlineManager.storeOfflineData(key, 'api-cache', data);
      console.log(`Fetched and cached fresh data for ${key}`);
      return data;
    } catch (error) {
      // If fetch fails but we have cached data, return it
      if (cachedData) {
        console.warn(`Fetch failed for ${key}, returning stale cached data`);
        return cachedData.data;
      }
      throw error;
    }
  };
};

export default offlineManager;