/**
 * Navigate to a route registered by the current navigator or one of its
 * parents. Role dashboards live inside tab navigators, while receipts and
 * management screens live in the wrapping role stack.
 */
export const navigateToAvailableRoute = (
  navigation: any,
  routeName: string,
  params?: Record<string, unknown>
): boolean => {
  let candidate = navigation;

  while (candidate) {
    const routeNames = candidate.getState?.()?.routeNames as string[] | undefined;
    if (routeNames?.includes(routeName)) {
      candidate.navigate(routeName, params);
      return true;
    }
    candidate = candidate.getParent?.();
  }

  return false;
};
