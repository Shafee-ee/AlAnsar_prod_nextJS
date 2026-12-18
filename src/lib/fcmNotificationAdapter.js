import { removeInvalidPushToken } from "./nativePushDevices.js";

export function fcmNotificationAdapter(db, messaging) {
  return async ({ device, idempotencyKey, publicCalendar, signal }) => {
    if (signal.aborted) return "retry";
    const kn = device.language === "kn";
    const localized = device.message?.content?.[kn ? "kn" : "en"];
    const notification = localized?.title && localized?.body
      ? localized
      : {
        title: kn ? "ಅಲ್ ಅನ್ಸಾರ್ ವಾರಪತ್ರಿಕೆ" : "Al Ansar Weekly",
        body: publicCalendar
          ? (kn ? "ಕ್ಯಾಲೆಂಡರ್‌ನಲ್ಲಿ ಹೊಸ ಮಾಹಿತಿ ಲಭ್ಯವಿದೆ." : "A calendar update is available.")
          : (kn ? "ಹೊಸ ಅಧಿಸೂಚನೆ ಲಭ್ಯವಿದೆ." : "A new notification is available."),
      };
    try {
      await messaging.send({
        token: device.token, notification,
        data: {
          kind: publicCalendar ? "calendar" : "inbox", deliveryId: idempotencyKey,
          ...(device.message?.destination && { destination: device.message.destination }),
        },
        android: { ttl: 0, notification: { tag: idempotencyKey } },
        apns: { headers: { "apns-expiration": "0", "apns-collapse-id": idempotencyKey } },
      });
      return "delivered";
    } catch (error) {
      if (["messaging/registration-token-not-registered", "messaging/invalid-registration-token"].includes(error.code)) {
        await removeInvalidPushToken(db, device.installationId, device.token);
        return "permanent";
      }
      return error.code === "messaging/mismatched-credential" ? "permanent" : "retry";
    }
  };
}
