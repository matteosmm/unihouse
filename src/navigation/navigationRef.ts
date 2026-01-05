import { createNavigationContainerRef, ParamListBase } from '@react-navigation/native';

export const navigationRef = createNavigationContainerRef<ParamListBase>();

export const navigate = (name: keyof ParamListBase | string, params?: object) => {
  if (navigationRef.isReady()) {
    const args = params === undefined ? [name] : [name, params];
    (navigationRef.navigate as (...args: any[]) => void)(...args);
  }
};
