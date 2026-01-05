// Type declarations for modules without TypeScript definitions

declare module 'react-native';
declare module 'expo-notifications';
declare module '@react-native-picker/picker' {
  import { Component } from 'react';
  
  export interface PickerProps<T> {
    selectedValue?: T;
    onValueChange?: (itemValue: T, itemIndex: number) => void;
    enabled?: boolean;
    mode?: 'dialog' | 'dropdown';
    style?: any;
    children?: React.ReactNode;
  }
  
  export interface PickerItemProps<T> {
    label: string;
    value: T;
    color?: string;
    enabled?: boolean;
    style?: any;
  }
  
  export class Picker<T = any> extends Component<PickerProps<T>> {
    static Item: React.FC<PickerItemProps<any>>;
  }
}
declare module 'expo-linear-gradient';
declare module 'expo-image-picker';
declare module '@expo/vector-icons';
declare module 'expo-status-bar';
declare module 'react-native-safe-area-context';
declare module '@react-navigation/native';
declare module '@react-navigation/stack';
declare module '@react-navigation/bottom-tabs';
