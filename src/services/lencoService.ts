import axios from 'axios';

// Lenco API Configuration
const LENCO_API_URL = 'https://api.lenco.co/v2/';
const LENCO_PUBLIC_KEY = 'pub-a7d60f0f64c9dcf084e0f25045e25280e4ed9d086dae44df';
const LENCO_SERVICE_KEY = 'e42513637f7ce227badd2bca1b8b9a01a1a3a54f0652a43f20dd83fe92f9e317';

export interface PaymentRequest {
  amount: number;
  currency: string;
  reference: string;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  payment_method: 'mtn_money' | 'airtel_money';
  callback_url?: string;
}

export interface PaymentResponse {
  success: boolean;
  reference: string;
  payment_url?: string;
  authorization_code?: string;
  message?: string;
  transaction_id?: string;
}

export interface PaymentVerification {
  success: boolean;
  status: 'pending' | 'success' | 'failed';
  amount: number;
  reference: string;
  paid_at?: string;
  message?: string;
}

class LencoService {
  private apiUrl: string;
  private publicKey: string;
  private serviceKey: string;

  constructor() {
    this.apiUrl = LENCO_API_URL;
    this.publicKey = LENCO_PUBLIC_KEY;
    this.serviceKey = LENCO_SERVICE_KEY;
  }

  /**
   * Initialize a payment transaction
   */
  async initiatePayment(paymentData: PaymentRequest): Promise<PaymentResponse> {
    try {
      console.log('=== Lenco Payment Initiation ===');
      console.log('API URL:', this.apiUrl);
      console.log('Endpoint:', `${this.apiUrl}payments/initialize`);
      console.log('Payment Method:', paymentData.payment_method);
      console.log('Amount:', paymentData.amount);
      console.log('Phone:', paymentData.customer.phone);
      
      const requestBody = {
        amount: paymentData.amount * 100, // Convert to kobo/cents
        currency: paymentData.currency,
        reference: paymentData.reference,
        email: paymentData.customer.email,
        phone: paymentData.customer.phone,
        name: paymentData.customer.name,
        payment_method: paymentData.payment_method,
        callback_url: paymentData.callback_url || 'https://unihouse.app/payment/callback',
      };
      
      console.log('Request body:', JSON.stringify(requestBody, null, 2));
      
      const response = await axios.post(
        `${this.apiUrl}payments/initialize`,
        requestBody,
        {
          headers: {
            'Authorization': `Bearer ${this.serviceKey}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        }
      );

      console.log('Payment response status:', response.status);
      console.log('Payment response data:', JSON.stringify(response.data, null, 2));

      if (response.data.status === 'success' || response.data.success) {
        const data = response.data.data || response.data;
        return {
          success: true,
          reference: data.reference || paymentData.reference,
          payment_url: data.payment_url || data.authorization_url,
          authorization_code: data.authorization_code || data.access_code,
          transaction_id: data.transaction_id || data.id,
          message: 'Payment initialized successfully',
        };
      } else {
        console.error('Payment initialization failed:', response.data);
        return {
          success: false,
          reference: paymentData.reference,
          message: response.data.message || 'Payment initialization failed',
        };
      }
    } catch (error: any) {
      console.error('=== Lenco Payment Error ===');
      console.error('Status Code:', error.response?.status);
      console.error('Status Text:', error.response?.statusText);
      console.error('Error Data:', JSON.stringify(error.response?.data, null, 2));
      console.error('Error Message:', error.message);
      console.error('Request URL:', error.config?.url);
      console.error('Request Method:', error.config?.method);
      console.error('Request Headers:', error.config?.headers);
      
      return {
        success: false,
        reference: paymentData.reference,
        message: error.response?.data?.message || error.message || 'Failed to initialize payment. Please check your internet connection and try again.',
      };
    }
  }

  /**
   * Verify payment status
   */
  async verifyPayment(reference: string): Promise<PaymentVerification> {
    try {
      const response = await axios.get(
        `${this.apiUrl}payments/verify/${reference}`,
        {
          headers: {
            'Authorization': `Bearer ${this.serviceKey}`,
            'X-Public-Key': this.publicKey,
          },
        }
      );

      if (response.data.status === 'success') {
        const paymentData = response.data.data;
        return {
          success: true,
          status: paymentData.status === 'successful' ? 'success' : paymentData.status,
          amount: paymentData.amount,
          reference: paymentData.reference,
          paid_at: paymentData.paid_at,
          message: 'Payment verified successfully',
        };
      } else {
        return {
          success: false,
          status: 'failed',
          amount: 0,
          reference,
          message: response.data.message || 'Payment verification failed',
        };
      }
    } catch (error: any) {
      console.error('Payment Verification Error:', error.response?.data || error.message);
      return {
        success: false,
        status: 'failed',
        amount: 0,
        reference,
        message: error.response?.data?.message || 'Failed to verify payment',
      };
    }
  }

  /**
   * Initiate MTN Money payment
   */
  async initiateMTNPayment(
    amount: number,
    phone: string,
    reference: string,
    customerName: string,
    customerEmail: string
  ): Promise<PaymentResponse> {
    return this.initiatePayment({
      amount,
      currency: 'ZMW',
      reference,
      customer: {
        name: customerName,
        email: customerEmail,
        phone,
      },
      payment_method: 'mtn_money',
    });
  }

  /**
   * Initiate Airtel Money payment
   */
  async initiateAirtelPayment(
    amount: number,
    phone: string,
    reference: string,
    customerName: string,
    customerEmail: string
  ): Promise<PaymentResponse> {
    return this.initiatePayment({
      amount,
      currency: 'ZMW',
      reference,
      customer: {
        name: customerName,
        email: customerEmail,
        phone,
      },
      payment_method: 'airtel_money',
    });
  }

  /**
   * Generate unique payment reference
   */
  generateReference(bookingId: string): string {
    const timestamp = Date.now();
    return `UNIHOUSE-${bookingId.substring(0, 8).toUpperCase()}-${timestamp}`;
  }

  /**
   * Calculate payment deadline (3 days from now)
   */
  calculatePaymentDeadline(): string {
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + 3);
    return deadline.toISOString();
  }

  /**
   * Check if payment deadline has passed
   */
  isPaymentExpired(deadline: string): boolean {
    return new Date() > new Date(deadline);
  }
}

export const lencoService = new LencoService();
