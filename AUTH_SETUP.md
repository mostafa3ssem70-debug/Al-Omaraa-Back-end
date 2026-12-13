# Admin accounts and security-question password recovery

- The first admin account can be created once from the admin sign-in screen. Further admin accounts can only be created by a signed-in admin.
- Each account has a username, password, security question, and security answer. No SMS or email provider is required.
- Security answers are normalized and stored as bcrypt hashes. Five incorrect recovery answers temporarily lock recovery attempts for 15 minutes.
- Admins created before security questions were added should sign in and save a question and answer under **Admin accounts** before using password recovery.
- If an older admin has lost access before setting a question, another signed-in admin can create a replacement admin account.
