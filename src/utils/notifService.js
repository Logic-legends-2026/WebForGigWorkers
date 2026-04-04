import axios from 'axios';

const BACKEND_URL = '/api/notify';

/**
 * Sends a simulated physical notification (SMS/Email) via the Zyra Backend Bridge.
 * @param {string} to - Phone or Email
 * @param {string} message - Message body
 * @param {string} type - 'SMS' | 'EMAIL'
 * @param {object} settings - User's notificationSettings { sms: bool, email: bool, push: bool }
 */
export const sendPhysicalNotification = async (to, message, type = 'SMS', settings = {}) => {
  try {
    const response = await axios.post(BACKEND_URL, {
      to,
      message,
      type,
      settings
    });
    console.log(`[Zyra-Notif-Proxy] Physical Alert Simulation: ${response.data.success ? 'ACCEPTED' : 'IGNORED'}`);
    return response.data;
  } catch (error) {
    console.error('[Zyra-Notif-Proxy] Backend bridge unreachable:', error.message);
    return { error: error.message };
  }
};
