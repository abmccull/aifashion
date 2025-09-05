import { supabase } from './supabase';
import type { UserProfile } from '@/types';

export class AuthService {
  /**
   * Sign in with email and password
   */
  static async signIn(email: string, password: string) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      return { user: data.user, session: data.session };
    } catch (error) {
      console.error('Sign in error:', error);
      throw error;
    }
  }

  /**
   * Sign up with email and password
   */
  static async signUp(email: string, password: string, firstName?: string, lastName?: string) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: firstName,
            last_name: lastName,
          },
        },
      });

      if (error) throw error;

      // Create user profile
      if (data.user) {
        await this.createUserProfile(data.user.id, email, firstName, lastName);
      }

      return { user: data.user, session: data.session };
    } catch (error) {
      console.error('Sign up error:', error);
      throw error;
    }
  }

  /**
   * Sign out current user
   */
  static async signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      console.error('Sign out error:', error);
      throw error;
    }
  }

  /**
   * Get current user session
   */
  static async getCurrentSession() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      return session;
    } catch (error) {
      console.error('Get session error:', error);
      throw error;
    }
  }

  /**
   * Get current user
   */
  static async getCurrentUser() {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error) throw error;
      return user;
    } catch (error) {
      console.error('Get user error:', error);
      throw error;
    }
  }

  /**
   * Create user profile in database
   */
  private static async createUserProfile(
    userId: string,
    email: string,
    firstName?: string,
    lastName?: string
  ) {
    try {
      const { error } = await supabase
        .from('profiles')
        .insert({
          id: userId,
          email,
          first_name: firstName || null,
          last_name: lastName || null,
          analysis_count: 0,
          preferences: {
            notifications: true,
            cameraFlash: false,
            autoSave: true,
            ripenessAlerts: true,
            theme: 'system',
          },
        });

      if (error) throw error;
    } catch (error) {
      console.error('Create profile error:', error);
      throw error;
    }
  }

  /**
   * Get user profile
   */
  static async getUserProfile(userId: string): Promise<UserProfile | null> {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          *,
          subscriptions (*)
        `)
        .eq('id', userId)
        .single();

      if (error) throw error;

      return data ? {
        id: data.id,
        email: data.email,
        firstName: data.first_name,
        lastName: data.last_name,
        createdAt: new Date(data.created_at),
        analysisCount: data.analysis_count,
        preferences: data.preferences,
        subscription: data.subscriptions?.[0] ? {
          id: data.subscriptions[0].id,
          userId: data.subscriptions[0].user_id,
          planId: data.subscriptions[0].plan_id,
          status: data.subscriptions[0].status,
          startDate: new Date(data.subscriptions[0].start_date),
          endDate: new Date(data.subscriptions[0].end_date),
          autoRenew: data.subscriptions[0].auto_renew,
        } : undefined,
      } : null;
    } catch (error) {
      console.error('Get profile error:', error);
      throw error;
    }
  }

  /**
   * Update user profile
   */
  static async updateUserProfile(userId: string, updates: Partial<UserProfile>) {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          first_name: updates.firstName,
          last_name: updates.lastName,
          preferences: updates.preferences,
        })
        .eq('id', userId);

      if (error) throw error;
    } catch (error) {
      console.error('Update profile error:', error);
      throw error;
    }
  }

  /**
   * Reset password
   */
  static async resetPassword(email: string) {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
    } catch (error) {
      console.error('Reset password error:', error);
      throw error;
    }
  }
}