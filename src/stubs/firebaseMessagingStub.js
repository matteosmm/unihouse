const unsubscribe = () => {};

const messagingInstance = {
  setBackgroundMessageHandler: () => {},
  requestPermission: async () => 0,
  getInitialNotification: async () => null,
  onMessage: () => unsubscribe,
  onNotificationOpenedApp: () => unsubscribe,
  onTokenRefresh: () => unsubscribe,
  deleteToken: async () => {},
  getToken: async () => null,
};

const messaging = () => messagingInstance;
messaging.AuthorizationStatus = {
  NOT_DETERMINED: -1,
  DENIED: 0,
  AUTHORIZED: 1,
  PROVISIONAL: 2,
};

module.exports = messaging;
module.exports.default = messaging;
