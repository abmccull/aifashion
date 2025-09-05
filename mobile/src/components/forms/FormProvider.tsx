import React, { createContext, useContext, useCallback } from 'react';
import { 
  useForm, 
  FormProvider as RHFFormProvider,
  UseFormReturn,
  FieldValues,
  SubmitHandler,
  useWatch
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Keyboard, Alert } from 'react-native';
import { useAppStore } from '../../store';

// Form validation schemas
export const validationSchemas = {
  // User registration/profile
  userProfile: z.object({
    firstName: z.string()
      .min(2, 'First name must be at least 2 characters')
      .max(50, 'First name must be less than 50 characters')
      .regex(/^[a-zA-Z\s]*$/, 'First name can only contain letters and spaces'),
    lastName: z.string()
      .min(2, 'Last name must be at least 2 characters')
      .max(50, 'Last name must be less than 50 characters')
      .regex(/^[a-zA-Z\s]*$/, 'Last name can only contain letters and spaces'),
    email: z.string()
      .email('Please enter a valid email address')
      .min(1, 'Email is required'),
    phone: z.string()
      .regex(/^[\+]?[1-9][\d]{0,15}$/, 'Please enter a valid phone number')
      .optional()
      .or(z.literal('')),
    dateOfBirth: z.date()
      .max(new Date(), 'Date of birth cannot be in the future')
      .refine(
        (date) => {
          const age = new Date().getFullYear() - date.getFullYear();
          return age >= 13;
        },
        'You must be at least 13 years old'
      )
      .optional(),
  }),

  // Authentication
  signIn: z.object({
    email: z.string()
      .email('Please enter a valid email address')
      .min(1, 'Email is required'),
    password: z.string()
      .min(6, 'Password must be at least 6 characters')
      .min(1, 'Password is required'),
    rememberMe: z.boolean().optional().default(false)
  }),

  signUp: z.object({
    email: z.string()
      .email('Please enter a valid email address')
      .min(1, 'Email is required'),
    password: z.string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, 'Password must contain at least one lowercase letter, one uppercase letter, and one number'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    agreedToTerms: z.boolean()
      .refine((val) => val === true, 'You must agree to the terms and conditions')
  }).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  }),

  // Wardrobe item
  wardrobeItem: z.object({
    name: z.string()
      .min(1, 'Item name is required')
      .max(100, 'Item name must be less than 100 characters'),
    category: z.enum(['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessories'], {
      required_error: 'Please select a category'
    }),
    subcategory: z.string().optional(),
    brand: z.string()
      .max(50, 'Brand name must be less than 50 characters')
      .optional(),
    color: z.string()
      .min(1, 'Color is required')
      .max(30, 'Color must be less than 30 characters'),
    size: z.string()
      .min(1, 'Size is required')
      .max(10, 'Size must be less than 10 characters'),
    tags: z.array(z.string()).optional().default([]),
    notes: z.string()
      .max(500, 'Notes must be less than 500 characters')
      .optional(),
    purchaseDate: z.date().optional(),
    price: z.number()
      .min(0, 'Price cannot be negative')
      .max(10000, 'Price seems unusually high')
      .optional(),
  }),

  // Settings
  userSettings: z.object({
    notifications: z.boolean().default(true),
    biometricAuth: z.boolean().default(false),
    offlineMode: z.boolean().default(true),
    imageQuality: z.enum(['low', 'medium', 'high']).default('high'),
    autoSave: z.boolean().default(true),
    darkMode: z.boolean().default(false),
    language: z.string().optional().default('en'),
    analyticsOptIn: z.boolean().default(false),
  }),

  // Feedback/Support
  feedback: z.object({
    type: z.enum(['bug', 'feature', 'general', 'complaint'], {
      required_error: 'Please select a feedback type'
    }),
    subject: z.string()
      .min(5, 'Subject must be at least 5 characters')
      .max(100, 'Subject must be less than 100 characters'),
    message: z.string()
      .min(10, 'Message must be at least 10 characters')
      .max(1000, 'Message must be less than 1000 characters'),
    email: z.string()
      .email('Please enter a valid email address')
      .optional(),
    attachScreenshot: z.boolean().default(false),
  }),

  // Image upload
  imageUpload: z.object({
    image: z.any()
      .refine((file) => file !== null, 'Please select an image')
      .refine(
        (file) => file?.size <= 10 * 1024 * 1024, // 10MB
        'Image size must be less than 10MB'
      )
      .refine(
        (file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file?.type),
        'Only JPEG, PNG, and WebP images are supported'
      ),
    title: z.string()
      .max(100, 'Title must be less than 100 characters')
      .optional(),
    description: z.string()
      .max(500, 'Description must be less than 500 characters')
      .optional(),
  })
};

// Form context for advanced form management
interface FormContextType {
  isSubmitting: boolean;
  isDirty: boolean;
  hasErrors: boolean;
  submitCount: number;
  resetForm: () => void;
  clearErrors: () => void;
}

const FormContext = createContext<FormContextType | null>(null);

export const useFormContext = () => {
  const context = useContext(FormContext);
  if (!context) {
    throw new Error('useFormContext must be used within a FormProvider');
  }
  return context;
};

// Enhanced Form Provider component
interface EnhancedFormProviderProps<T extends FieldValues> {
  children: React.ReactNode;
  schema?: z.ZodSchema<T>;
  defaultValues?: Partial<T>;
  onSubmit: SubmitHandler<T>;
  onError?: (errors: any) => void;
  mode?: 'onChange' | 'onBlur' | 'onSubmit' | 'onTouched' | 'all';
  resetAfterSubmit?: boolean;
  showSuccessMessage?: boolean;
  autoSave?: boolean;
  autoSaveDelay?: number;
}

export function EnhancedFormProvider<T extends FieldValues>({
  children,
  schema,
  defaultValues,
  onSubmit,
  onError,
  mode = 'onChange',
  resetAfterSubmit = false,
  showSuccessMessage = true,
  autoSave = false,
  autoSaveDelay = 2000,
}: EnhancedFormProviderProps<T>) {
  const { addError } = useAppStore();

  const methods = useForm<T>({
    resolver: schema ? zodResolver(schema) : undefined,
    defaultValues,
    mode,
    criteriaMode: 'all'
  });

  const {
    handleSubmit,
    formState: { isSubmitting, isDirty, errors, submitCount },
    reset,
    clearErrors,
    trigger,
    getValues
  } = methods;

  // Auto-save functionality
  const watchedValues = useWatch({ control: methods.control });
  
  const autoSaveRef = React.useRef<NodeJS.Timeout>();
  
  React.useEffect(() => {
    if (autoSave && isDirty && Object.keys(errors).length === 0) {
      if (autoSaveRef.current) {
        clearTimeout(autoSaveRef.current);
      }
      
      autoSaveRef.current = setTimeout(async () => {
        try {
          const values = getValues();
          // Validate before auto-saving
          const isValid = await trigger();
          if (isValid) {
            // Call onSubmit with auto-save flag
            await onSubmit(values);
            console.log('Form auto-saved');
          }
        } catch (error) {
          console.warn('Auto-save failed:', error);
        }
      }, autoSaveDelay);
    }

    return () => {
      if (autoSaveRef.current) {
        clearTimeout(autoSaveRef.current);
      }
    };
  }, [watchedValues, autoSave, autoSaveDelay, isDirty, errors, onSubmit, trigger, getValues]);

  const enhancedOnSubmit = useCallback(async (data: T) => {
    try {
      // Dismiss keyboard
      Keyboard.dismiss();
      
      // Call the provided onSubmit handler
      await onSubmit(data);
      
      // Show success message if enabled
      if (showSuccessMessage) {
        Alert.alert('Success', 'Form submitted successfully!');
      }
      
      // Reset form if requested
      if (resetAfterSubmit) {
        reset();
      }
    } catch (error: any) {
      console.error('Form submission error:', error);
      
      // Add error to global state
      addError({
        message: error.message || 'Form submission failed',
        severity: 'medium'
      });
      
      // Show error alert
      Alert.alert(
        'Submission Failed',
        error.message || 'There was an error submitting the form. Please try again.',
        [{ text: 'OK' }]
      );
    }
  }, [onSubmit, showSuccessMessage, resetAfterSubmit, reset, addError]);

  const enhancedOnError = useCallback((errors: any) => {
    console.warn('Form validation errors:', errors);
    
    // Call provided error handler
    onError?.(errors);
    
    // Add validation error to global state
    const errorMessages = Object.values(errors)
      .map((error: any) => error.message)
      .join(', ');
    
    if (errorMessages) {
      addError({
        message: `Form validation failed: ${errorMessages}`,
        severity: 'low'
      });
    }
  }, [onError, addError]);

  const contextValue: FormContextType = {
    isSubmitting,
    isDirty,
    hasErrors: Object.keys(errors).length > 0,
    submitCount,
    resetForm: () => reset(),
    clearErrors: () => clearErrors()
  };

  return (
    <FormContext.Provider value={contextValue}>
      <RHFFormProvider {...methods}>
        {children}
      </RHFFormProvider>
    </FormContext.Provider>
  );
}

// Form field validation utilities
export const fieldValidation = {
  // Real-time validation helpers
  validateEmail: (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  },

  validatePassword: (password: string): {
    isValid: boolean;
    score: number;
    feedback: string[];
  } => {
    const feedback: string[] = [];
    let score = 0;

    if (password.length >= 8) score++;
    else feedback.push('At least 8 characters');

    if (/[a-z]/.test(password)) score++;
    else feedback.push('At least one lowercase letter');

    if (/[A-Z]/.test(password)) score++;
    else feedback.push('At least one uppercase letter');

    if (/\d/.test(password)) score++;
    else feedback.push('At least one number');

    if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score++;
    else feedback.push('At least one special character');

    return {
      isValid: score >= 4,
      score,
      feedback
    };
  },

  validatePhoneNumber: (phone: string): boolean => {
    const phoneRegex = /^[\+]?[1-9][\d]{0,15}$/;
    return phoneRegex.test(phone.replace(/\s+/g, ''));
  },

  // Field formatting helpers
  formatPhoneNumber: (value: string): string => {
    const cleaned = value.replace(/\D/g, '');
    const match = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
    if (match) {
      return `(${match[1]}) ${match[2]}-${match[3]}`;
    }
    return value;
  },

  formatCurrency: (value: string): string => {
    const numericValue = parseFloat(value.replace(/[^0-9.]/g, ''));
    return isNaN(numericValue) ? '' : numericValue.toFixed(2);
  },

  // Input sanitization
  sanitizeInput: (value: string, type: 'text' | 'numeric' | 'alphanumeric' = 'text'): string => {
    switch (type) {
      case 'numeric':
        return value.replace(/[^0-9.]/g, '');
      case 'alphanumeric':
        return value.replace(/[^a-zA-Z0-9]/g, '');
      default:
        return value.trim();
    }
  }
};

// Form submission states
export enum FormSubmissionState {
  IDLE = 'idle',
  VALIDATING = 'validating',
  SUBMITTING = 'submitting',
  SUCCESS = 'success',
  ERROR = 'error'
}

export type { UseFormReturn };
export { z as validationSchema };