import React, { useState, useCallback, useRef, useImperativeHandle, forwardRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Platform,
  TextInputProps,
  ViewStyle,
  TextStyle,
  Pressable
} from 'react-native';
import { useController, useFormContext } from 'react-hook-form';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../theme/ThemeProvider';

// Form input types
interface BaseFormInputProps {
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  helperText?: string;
  leftIcon?: string;
  rightIcon?: string;
  onRightIconPress?: () => void;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
  labelStyle?: TextStyle;
  errorStyle?: TextStyle;
  testID?: string;
}

interface TextFormInputProps extends BaseFormInputProps, Omit<TextInputProps, 'value' | 'onChangeText'> {
  type?: 'text' | 'email' | 'password' | 'phone' | 'numeric';
  validate?: (value: string) => string | boolean;
  format?: (value: string) => string;
  maxLength?: number;
  showCharacterCount?: boolean;
}

interface FormInputRef {
  focus: () => void;
  blur: () => void;
  clear: () => void;
  isFocused: () => boolean;
}

// Enhanced Text Input Component
export const FormInput = forwardRef<FormInputRef, TextFormInputProps>(({
  name,
  label,
  placeholder,
  required = false,
  disabled = false,
  helperText,
  leftIcon,
  rightIcon,
  onRightIconPress,
  containerStyle,
  inputStyle,
  labelStyle,
  errorStyle,
  type = 'text',
  validate,
  format,
  maxLength,
  showCharacterCount = false,
  testID,
  ...textInputProps
}, ref) => {
  const { theme } = useTheme();
  const { control } = useFormContext();
  const inputRef = useRef<TextInput>(null);
  
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  const labelAnimation = useRef(new Animated.Value(0)).current;
  
  const {
    field: { onChange, onBlur, value },
    fieldState: { error, invalid }
  } = useController({
    name,
    control,
    rules: {
      required: required ? `${label} is required` : false,
      validate
    }
  });

  // Expose input methods through ref
  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    blur: () => inputRef.current?.blur(),
    clear: () => onChange(''),
    isFocused: () => isFocused
  }));

  // Animate label
  const animateLabel = useCallback((focused: boolean, hasValue: boolean) => {
    Animated.timing(labelAnimation, {
      toValue: focused || hasValue ? 1 : 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [labelAnimation]);

  // Handle focus
  const handleFocus = useCallback((e: any) => {
    setIsFocused(true);
    animateLabel(true, !!value);
    textInputProps.onFocus?.(e);
  }, [value, animateLabel, textInputProps]);

  // Handle blur
  const handleBlur = useCallback((e: any) => {
    setIsFocused(false);
    animateLabel(false, !!value);
    onBlur();
    textInputProps.onBlur?.(e);
  }, [value, animateLabel, onBlur, textInputProps]);

  // Handle text change with formatting
  const handleChangeText = useCallback((text: string) => {
    let formattedText = text;
    
    // Apply formatting based on input type
    if (format) {
      formattedText = format(text);
    } else {
      switch (type) {
        case 'phone':
          formattedText = formatPhoneNumber(text);
          break;
        case 'numeric':
          formattedText = text.replace(/[^0-9.]/g, '');
          break;
        case 'email':
          formattedText = text.toLowerCase().trim();
          break;
      }
    }
    
    onChange(formattedText);
  }, [onChange, format, type]);

  // Phone number formatter
  const formatPhoneNumber = (value: string): string => {
    const cleaned = value.replace(/\D/g, '');
    const match = cleaned.match(/^(\d{3})(\d{3})(\d{4})$/);
    if (match) {
      return `(${match[1]}) ${match[2]}-${match[3]}`;
    }
    return value;
  };

  // Get input props based on type
  const getInputProps = (): Partial<TextInputProps> => {
    const baseProps = {
      autoCapitalize: 'none' as const,
      autoComplete: 'off' as const,
      autoCorrect: false,
    };

    switch (type) {
      case 'email':
        return {
          ...baseProps,
          keyboardType: 'email-address',
          autoComplete: 'email',
          textContentType: 'emailAddress',
        };
      case 'password':
        return {
          ...baseProps,
          secureTextEntry: !showPassword,
          autoComplete: 'password',
          textContentType: 'password',
        };
      case 'phone':
        return {
          ...baseProps,
          keyboardType: 'phone-pad',
          autoComplete: 'tel',
          textContentType: 'telephoneNumber',
          maxLength: 14, // Formatted phone number length
        };
      case 'numeric':
        return {
          ...baseProps,
          keyboardType: 'numeric',
        };
      default:
        return baseProps;
    }
  };

  // Label position animation
  const labelStyle = {
    position: 'absolute' as const,
    left: leftIcon ? 40 : 16,
    top: labelAnimation.interpolate({
      inputRange: [0, 1],
      outputRange: [20, 8],
    }),
    fontSize: labelAnimation.interpolate({
      inputRange: [0, 1],
      outputRange: [16, 12],
    }),
    color: labelAnimation.interpolate({
      inputRange: [0, 1],
      outputRange: [theme.colors.textSecondary, isFocused ? theme.colors.primary : theme.colors.textSecondary],
    }),
  };

  const inputContainerStyle = [
    styles.inputContainer,
    {
      borderColor: error ? theme.colors.error : isFocused ? theme.colors.primary : theme.colors.border,
      backgroundColor: disabled ? theme.colors.backgroundSecondary : theme.colors.backgroundPrimary,
    },
    containerStyle
  ];

  const textInputStyle = [
    styles.textInput,
    {
      color: theme.colors.textPrimary,
      paddingLeft: leftIcon ? 40 : 16,
      paddingRight: rightIcon || type === 'password' ? 40 : 16,
    },
    inputStyle
  ];

  return (
    <View style={styles.container}>
      <View style={inputContainerStyle}>
        {/* Left Icon */}
        {leftIcon && (
          <View style={styles.leftIconContainer}>
            <Icon name={leftIcon} size={24} color={theme.colors.textSecondary} />
          </View>
        )}

        {/* Animated Label */}
        <Animated.Text style={[labelStyle, labelStyle]}>
          {label}{required && ' *'}
        </Animated.Text>

        {/* Text Input */}
        <TextInput
          ref={inputRef}
          style={textInputStyle}
          value={value || ''}
          onChangeText={handleChangeText}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={isFocused ? placeholder : undefined}
          placeholderTextColor={theme.colors.textSecondary}
          editable={!disabled}
          maxLength={maxLength}
          testID={testID}
          {...getInputProps()}
          {...textInputProps}
        />

        {/* Right Icon */}
        {(rightIcon || type === 'password') && (
          <TouchableOpacity
            style={styles.rightIconContainer}
            onPress={type === 'password' ? () => setShowPassword(!showPassword) : onRightIconPress}
            testID={`${testID}-right-icon`}
          >
            <Icon 
              name={type === 'password' ? (showPassword ? 'visibility-off' : 'visibility') : rightIcon!} 
              size={24} 
              color={theme.colors.textSecondary} 
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Helper Text, Error, or Character Count */}
      <View style={styles.bottomContainer}>
        <View style={styles.helperContainer}>
          {error ? (
            <Text style={[styles.errorText, { color: theme.colors.error }, errorStyle]}>
              {error.message}
            </Text>
          ) : helperText ? (
            <Text style={[styles.helperText, { color: theme.colors.textSecondary }]}>
              {helperText}
            </Text>
          ) : null}
        </View>

        {/* Character Count */}
        {showCharacterCount && maxLength && (
          <Text style={[styles.characterCount, { color: theme.colors.textSecondary }]}>
            {(value?.length || 0)}/{maxLength}
          </Text>
        )}
      </View>
    </View>
  );
});

// Select/Picker Input Component
interface SelectOption {
  label: string;
  value: string;
}

interface FormSelectProps extends BaseFormInputProps {
  options: SelectOption[];
  multiple?: boolean;
  searchable?: boolean;
  onSelect?: (value: string | string[]) => void;
}

export const FormSelect: React.FC<FormSelectProps> = ({
  name,
  label,
  placeholder = 'Select an option',
  required = false,
  disabled = false,
  options,
  multiple = false,
  searchable = false,
  onSelect,
  containerStyle,
  testID,
}) => {
  const { theme } = useTheme();
  const { control } = useFormContext();
  const [isOpen, setIsOpen] = useState(false);
  const [searchText, setSearchText] = useState('');

  const {
    field: { onChange, value },
    fieldState: { error }
  } = useController({
    name,
    control,
    rules: { required: required ? `${label} is required` : false }
  });

  const filteredOptions = searchable
    ? options.filter(option =>
        option.label.toLowerCase().includes(searchText.toLowerCase())
      )
    : options;

  const selectedOption = options.find(opt => opt.value === value);
  const displayValue = selectedOption?.label || placeholder;

  const handleSelect = (optionValue: string) => {
    if (multiple) {
      const currentValues = Array.isArray(value) ? value : [];
      const newValues = currentValues.includes(optionValue)
        ? currentValues.filter(v => v !== optionValue)
        : [...currentValues, optionValue];
      onChange(newValues);
      onSelect?.(newValues);
    } else {
      onChange(optionValue);
      onSelect?.(optionValue);
      setIsOpen(false);
    }
  };

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[styles.label, { color: theme.colors.textPrimary }]}>
        {label}{required && ' *'}
      </Text>

      <Pressable
        style={[
          styles.selectContainer,
          {
            borderColor: error ? theme.colors.error : theme.colors.border,
            backgroundColor: disabled ? theme.colors.backgroundSecondary : theme.colors.backgroundPrimary,
          }
        ]}
        onPress={() => !disabled && setIsOpen(!isOpen)}
        testID={testID}
      >
        <Text
          style={[
            styles.selectText,
            {
              color: selectedOption ? theme.colors.textPrimary : theme.colors.textSecondary,
            }
          ]}
        >
          {displayValue}
        </Text>
        <Icon 
          name={isOpen ? 'keyboard-arrow-up' : 'keyboard-arrow-down'} 
          size={24} 
          color={theme.colors.textSecondary} 
        />
      </Pressable>

      {/* Dropdown Options */}
      {isOpen && (
        <View style={[styles.dropdown, { backgroundColor: theme.colors.backgroundPrimary }]}>
          {searchable && (
            <TextInput
              style={[styles.searchInput, { color: theme.colors.textPrimary, borderColor: theme.colors.border }]}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search..."
              placeholderTextColor={theme.colors.textSecondary}
            />
          )}
          
          {filteredOptions.map((option) => (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.option,
                { backgroundColor: value === option.value ? theme.colors.primaryLight : 'transparent' }
              ]}
              onPress={() => handleSelect(option.value)}
              testID={`${testID}-option-${option.value}`}
            >
              <Text style={[styles.optionText, { color: theme.colors.textPrimary }]}>
                {option.label}
              </Text>
              {(multiple && Array.isArray(value) && value.includes(option.value)) ||
               (!multiple && value === option.value) ? (
                <Icon name="check" size={20} color={theme.colors.primary} />
              ) : null}
            </TouchableOpacity>
          ))}
        </View>
      )}

      {error && (
        <Text style={[styles.errorText, { color: theme.colors.error }]}>
          {error.message}
        </Text>
      )}
    </View>
  );
};

// Switch/Toggle Input Component
interface FormSwitchProps extends BaseFormInputProps {
  onValueChange?: (value: boolean) => void;
}

export const FormSwitch: React.FC<FormSwitchProps> = ({
  name,
  label,
  helperText,
  disabled = false,
  onValueChange,
  containerStyle,
  testID,
}) => {
  const { theme } = useTheme();
  const { control } = useFormContext();

  const {
    field: { onChange, value }
  } = useController({
    name,
    control,
    defaultValue: false
  });

  const handleValueChange = (newValue: boolean) => {
    onChange(newValue);
    onValueChange?.(newValue);
  };

  return (
    <View style={[styles.switchContainer, containerStyle]}>
      <View style={styles.switchContent}>
        <View>
          <Text style={[styles.switchLabel, { color: theme.colors.textPrimary }]}>
            {label}
          </Text>
          {helperText && (
            <Text style={[styles.helperText, { color: theme.colors.textSecondary }]}>
              {helperText}
            </Text>
          )}
        </View>
        
        <TouchableOpacity
          style={[
            styles.switch,
            {
              backgroundColor: value ? theme.colors.primary : theme.colors.border,
            }
          ]}
          onPress={() => !disabled && handleValueChange(!value)}
          disabled={disabled}
          testID={testID}
        >
          <Animated.View
            style={[
              styles.switchThumb,
              {
                backgroundColor: theme.colors.backgroundPrimary,
                transform: [{ translateX: value ? 20 : 0 }],
              }
            ]}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  inputContainer: {
    position: 'relative',
    borderWidth: 1,
    borderRadius: 8,
    minHeight: 56,
    justifyContent: 'center',
  },
  textInput: {
    fontSize: 16,
    paddingTop: 24,
    paddingBottom: 8,
    paddingHorizontal: 16,
    minHeight: 56,
    ...Platform.select({
      ios: {
        paddingVertical: 16,
      },
    }),
  },
  leftIconContainer: {
    position: 'absolute',
    left: 12,
    top: 16,
    zIndex: 1,
  },
  rightIconContainer: {
    position: 'absolute',
    right: 12,
    top: 16,
    zIndex: 1,
  },
  bottomContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  helperContainer: {
    flex: 1,
  },
  helperText: {
    fontSize: 12,
    marginTop: 4,
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
  },
  characterCount: {
    fontSize: 12,
    marginTop: 4,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 8,
  },
  selectContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderWidth: 1,
    borderRadius: 8,
    minHeight: 56,
  },
  selectText: {
    fontSize: 16,
    flex: 1,
  },
  dropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    borderWidth: 1,
    borderTopWidth: 0,
    borderRadius: 8,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    maxHeight: 200,
    zIndex: 1000,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  searchInput: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    fontSize: 14,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  optionText: {
    fontSize: 16,
    flex: 1,
  },
  switchContainer: {
    marginBottom: 16,
  },
  switchContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabel: {
    fontSize: 16,
    fontWeight: '500',
  },
  switch: {
    width: 50,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  switchThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 1,
  },
});

FormInput.displayName = 'FormInput';

export default FormInput;