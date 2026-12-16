# Validation

The Express API is the authority. The customer and admin apps repeat the same checks before a request. Login still accepts passwords created before the current new-password rules.

## Signup

Every public signup sends `name`, `email`, `password`, and `role` (`customer` or `provider`). The name is trimmed and must be 2 to 60 characters. Spaces, apostrophes, hyphens, and non-Latin letters are allowed.

Confirm password is compared only in the customer app. It is not an API field.

| Account | Role sent | Required beyond name, email, and password | Stored profile |
|---|---|---|---|
| Individual customer | `customer` | Phone | Customer profile without company size |
| Enterprise customer | `customer` | `companySize` (`1-10`, `11-50`, `51-200`, `201-500`, `501-1000`, `1000+`) | `CustomerProfile.companySize`, and `companyName` set from the account name. Phone is omitted. |
| Provider | `provider` | Phone, `categories`, and `skills` | Provider profile with those categories and skills |

A customer request with neither phone nor `companySize` is rejected. A provider request that includes `companySize` is rejected. Company size is never stored on `User.phone`.

An email or phone that is already stored returns HTTP 409: `An account with these details already exists. Sign in or reset your password.` The body does not say which field matched. Forgot-password still returns `{ message: "OTP sent" }` when no account exists.

## Provider category and skills

Provider signup requires 1 to 5 categories and 1 to 15 skills. Each value is trimmed and must be 1 to 40 characters. A missing list, null, an empty list, a non-array, or a whitespace-only entry returns HTTP 400, and no account is created. Signup does not fill in `Website` when the category is omitted.

Customer and enterprise signup do not require these fields. A category name that passes the length rule is accepted at signup, including a name added later by an administrator. Creating a gig still requires an active category from the category collection.

## Provider admin approval

New provider signup stores `providerApprovalStatus: pending`. Email OTP sets `isVerified` only. Customers do not receive the field. A provider document with no approval field keeps the previous public visibility. Pending and rejected providers stay out of customer discovery, search, landing counts, public profiles, public gigs, and new conversations. An admin approves or rejects from the admin API. A rejected provider can request another review, which returns the account to pending.

## Email

Signup, login, OTP, and password reset trim the address, check it with Zod’s email rule, and store it in lowercase. The check does not prove the mailbox exists.

## Password

New passwords, used at signup and reset:

- 8 to 128 characters.
- At most 72 UTF-8 bytes. A longer password is rejected. bcryptjs would otherwise store only the first 72 bytes.
- Not whitespace only. Spaces inside a password are kept, and the stored password is not trimmed.
- Not one of a small local list of common passwords. The comparison is case-insensitive against the typed value and against that value with surrounding whitespace removed. No password is sent to an external service.

Login accepts any non-empty password up to 128 characters, including a common password and a password longer than 72 UTF-8 bytes.

## Phone

Numbers are parsed with `libphonenumber-js` (`max` metadata). India (`IN`) is the default country. A national number uses the selected country. A value that already starts with `+` is parsed as an international number, so a second country code is not added. Valid numbers are stored as E.164. Empty input and a malformed number are different results. There is no phone OTP, and a stored number is not treated as verified.

Phone is required for provider signup and for an individual customer. Enterprise signup may omit it.

Duplicate lookup also matches exact legacy spellings of a valid number: E.164, a space or hyphen after the calling code, the Indian `98765 43210` grouping, national digits, a leading `0`, and a `91` prefix. It does not scan the collection with a regular expression.

`User.phone` is optional. The schema index `phone_unique_present` is unique only when `phone` is a non-empty string (`{ phone: { $type: "string", $gt: "" } }`). Mongoose does not replace an older index by itself. `npm run migrate:phone-index` is a dry run unless `--apply` is passed. It runs only when `NODE_ENV=development` and `MONGODB_URI` are set in the process environment to a local database. It refuses production, Atlas, and any other non-local host, and it does not read the URI from `.env`. Apply stops before changing indexes when exact duplicate phones, normalized collisions, non-string phones, whitespace-only phones, or an unexpected phone index are present. After more than one user has no phone, recreating the old unique `phone_1` index fails. `npm run test:phone-index` covers that plan on an in-memory database. It is not a restored production copy.

## Password reset

Reset is an email OTP, not a link. The code is a salted HMAC-SHA256 value. A plaintext code or a legacy bcrypt hash does not match. Expiry comes from `OTP_EXPIRY_MIN`. A code at or before that instant is rejected and cleared. Five wrong attempts lock the code and clear it. A later correct code then fails until a new one is issued. A successful reset stores the new password and clears the reset code, so the same code cannot be reused.

A resend waits 45 seconds. More than five resends in one hour are rejected. A successful resend replaces the stored code. Forgot-password returns `{ message: "OTP sent" }` when the account is missing and also when another code is requested during the cooldown. `DEV_OTP` is rejected when `NODE_ENV` is production. Verification and reset use separate codes.
