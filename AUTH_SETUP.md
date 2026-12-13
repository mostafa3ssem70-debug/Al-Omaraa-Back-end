# Admin accounts and password recovery

- The first admin account can be created once from the admin sign-in screen. Further admin accounts can only be created by a signed-in admin.
- Admin accounts require a username, email address, and password. Existing admins can add their recovery email from **Admin accounts** in the dashboard.
- Password recovery sends a one-time reset link through Resend. Configure these backend environment variables locally and in the backend deployment:

```env
RESEND_API_KEY=your_resend_api_key
EMAIL_FROM=Store Admin <verified-sender@example.com>
FRONTEND_URL=https://your-store-frontend.example.com
```

The sender domain must be verified with Resend. Keep these values on the backend; never add the email API key to frontend environment variables. Reset links expire after 30 minutes.
