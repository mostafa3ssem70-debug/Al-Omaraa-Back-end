# Admin accounts and SMS password recovery

- The first admin account can be created once from the admin sign-in screen. Further admin accounts can only be created by a signed-in admin.
- Admin accounts require a username, Egyptian mobile number, and password. Enter a local number such as `01012345678`; the backend normalizes it to `+201012345678` for Twilio.
- Password recovery sends a verification code by SMS using Twilio Verify. Configure these backend environment variables locally and in the backend deployment:

```env
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_VERIFY_SERVICE_SID=your_verify_service_sid
```

Create and enable an SMS Verify service in Twilio. Keep these credentials on the backend; never add them to frontend environment variables. Verification codes are managed by Twilio and expire according to the Verify service settings. The backend also limits repeat code requests for the same account to one per minute.

Admins created before phone numbers were added must sign in once and save their phone number under **Admin accounts** before SMS recovery can be used.
