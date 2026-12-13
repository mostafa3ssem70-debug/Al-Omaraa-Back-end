# Admin accounts and security-question password recovery

- Without a hidden owner account, the first admin can be created once from the sign-in screen. When the hidden owner account is enabled, create regular admin accounts from its signed-in dashboard instead.
- Each account has a username, password, security question, and security answer. No SMS or email provider is required.
- Security answers are normalized and stored as bcrypt hashes. Five incorrect recovery answers temporarily lock recovery attempts for 15 minutes.
- Admins created before security questions were added should sign in and save a question and answer under **Admin accounts** before using password recovery.
- If an older admin has lost access before setting a question, another signed-in admin can create a replacement admin account.

## Hidden site-owner account

Set `OWNER_ADMIN_USERNAME` and `OWNER_ADMIN_PASSWORD` in the backend `.env` file to enable the private owner login. This identity is not stored in MongoDB and never appears in the admin accounts list. It can manage the site using the same protected backend endpoints.

When enabled, existing regular admin accounts are prevented from logging in. The owner can remove them with **حذف الكل** in the admin accounts window and create replacement admin accounts there. New accounts created by the owner remain able to log in. Choose an owner username that is not already used by a regular admin account.

Keep `.env` private and do not commit it. Set the same two variables in the backend hosting provider's environment settings when deploying; a local `.env` file is not uploaded automatically. Changing either credential invalidates existing owner sessions after the next protected request. Owner credentials do not use security-question recovery; edit them in the backend environment settings.
