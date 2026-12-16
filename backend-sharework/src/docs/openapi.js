const errorShape = {
  type: 'object',
  required: ['success', 'message'],
  properties: {
    success: { type: 'boolean', example: false },
    message: { type: 'string' },
    details: {},
  },
};

const bearer = [{ bearerAuth: [] }];

export const openapiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ShareWork Backend API',
    version: '0.1.0',
    description:
      'Current ShareWork REST API. Success bodies use { success, ...payload }. Errors use { success: false, message } plus HTTP status. See docs/frontend-integration.md for frontend contract mappings.',
  },
  servers: [{ url: 'http://localhost:5000', description: 'Local development' }],
  tags: [
    { name: 'Health' },
    { name: 'Auth' },
    { name: 'Users' },
    { name: 'Discovery' },
    { name: 'Gigs' },
    { name: 'Provider' },
    { name: 'Conversations' },
    { name: 'Projects' },
    { name: 'Files' },
    { name: 'Payments' },
    { name: 'Categories' },
    { name: 'Gallery' },
    { name: 'Landing' },
    { name: 'Notifications' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: errorShape,
      User: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          email: { type: 'string' },
          phone: { type: 'string' },
          role: { type: 'string', enum: ['customer', 'provider', 'admin'] },
          avatar: { type: 'string' },
          isVerified: { type: 'boolean' },
          providerApprovalStatus: {
            type: 'string',
            enum: ['pending', 'approved', 'rejected'],
            description: 'Present for providers who entered the approval workflow. Omitted for customers. Null in admin payloads means a legacy provider with no approval field.',
          },
          isOnline: { type: 'boolean' },
          lastSeen: { type: 'string', format: 'date-time' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
    responses: {
      BadRequest: { description: 'Validation failed', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      Unauthorized: { description: 'Authentication required', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      Forbidden: { description: 'Role or ownership denied', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      NotFound: { description: 'Resource not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness',
        responses: { 200: { description: '{ ok, time, db, success, message }' } },
      },
    },
    '/openapi.json': {
      get: {
        tags: ['Health'],
        summary: 'OpenAPI document',
        responses: { 200: { description: 'OpenAPI 3 JSON' } },
      },
    },
    '/api-docs': {
      get: {
        tags: ['Health'],
        summary: 'Browsable API documentation',
        responses: { 200: { description: 'HTML documentation' } },
      },
    },
    '/api/files/{id}': {
      get: {
        tags: ['Files'],
        summary: 'Download a stored file. Portfolio is public. A change_proposal file is readable only by its owner or an admin. Deliverables and chat attachments require a project or conversation participant JWT.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'File bytes' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/auth/signup': {
      post: {
        tags: ['Auth'],
        summary: 'Public signup for customer or provider',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password', 'role'],
                properties: {
                  name: { type: 'string', minLength: 2, maxLength: 60 },
                  email: { type: 'string' },
                  phone: {
                    type: 'string',
                    description: 'Required for provider signup and for customer signup without companySize. Stored as E.164.',
                  },
                  phoneCountry: {
                    type: 'string',
                    description: 'ISO 3166-1 alpha-2 default used when phone is a national number. Defaults to IN.',
                  },
                  companySize: {
                    type: 'string',
                    enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'],
                    description: 'Customer enterprise signup only. Never stored in phone.',
                  },
                  password: {
                    type: 'string',
                    minLength: 12,
                    maxLength: 128,
                    description:
                      '12+ characters with an uppercase letter, a lowercase letter, a digit, and a symbol. No whitespace. At most 72 UTF-8 bytes.',
                  },
                  role: { type: 'string', enum: ['customer', 'provider'] },
                  skills: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 15,
                    items: { type: 'string', minLength: 1, maxLength: 40 },
                    description: 'Required when role is provider. At least one skill. Each value is trimmed and must be 1-40 characters. Not required for customer signup.',
                  },
                  categories: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 5,
                    items: { type: 'string', minLength: 1, maxLength: 40 },
                    description: 'Required when role is provider. At least one category name. Each value is trimmed and must be 1-40 characters. Omission does not assign a default category. Not required for customer signup.',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: { description: '{ success, user, requiresVerification, message, retryAfterSeconds }' },
          400: { $ref: '#/components/responses/BadRequest' },
          409: { description: 'Signup details conflict with an existing account. The body does not say whether the email or the phone matched, and it does not echo either value.' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login with email, password, and role',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'role'],
                properties: {
                  email: { type: 'string' },
                  password: { type: 'string' },
                  role: { type: 'string', enum: ['customer', 'provider', 'admin'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, user, token, refreshToken } or { success, user, requiresVerification, message, retryAfterSeconds } or admin { success, user, requiresOtp, message, retryAfterSeconds }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/auth/google': {
      post: {
        tags: ['Auth'],
        summary: 'Customer Google sign-in. Verifies a Google ID token and issues the existing access and refresh JWTs for customers only.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['credential'],
                properties: {
                  credential: {
                    type: 'string',
                    description: 'Google Identity Services ID token. The API verifies signature, audience, expiry, and issuer.',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description:
              'Verified customer session { success, user, token, refreshToken, created? }. A new non-authoritative email returns { success, user, requiresVerification, created, message, retryAfterSeconds } and no tokens. An existing non-authoritative customer returns { success, linkRequired, email } until ownership is proved. Gmail and matching Workspace hd claims can link an existing customer.',
          },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          503: { description: 'GOOGLE_CLIENT_ID is not configured' },
        },
      },
    },
    '/api/auth/google/link': {
      post: {
        tags: ['Auth'],
        summary: 'Prove ownership of an existing customer account before linking Google. Verifies the ID token again.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['credential'],
                properties: {
                  credential: { type: 'string' },
                  password: { type: 'string', description: 'Existing ShareWork password. Send this or otp or sendOtp.' },
                  otp: { type: 'string', description: '6-digit ShareWork verify OTP.' },
                  sendOtp: { type: 'boolean', enum: [true], description: 'Send a ShareWork verify OTP. Does not link yet.' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description:
              '{ success, user, token, refreshToken } after a successful proof. Unverified password proof returns requiresVerification and does not link. sendOtp returns the OTP challenge and no tokens.',
          },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          503: { description: 'GOOGLE_CLIENT_ID is not configured' },
        },
      },
    },
    '/api/auth/verify-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Verify email OTP and issue tokens. Verified admin login OTP also issues tokens here.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'otp'],
                properties: { email: { type: 'string' }, otp: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, verified, user, token, refreshToken }' },
          400: { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
    '/api/auth/resend-otp': {
      post: {
        tags: ['Auth'],
        summary: 'Resend a verification or password-reset OTP. Works after expiry. Does not require the previous OTP.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'purpose'],
                properties: {
                  email: { type: 'string' },
                  purpose: { type: 'string', enum: ['verify', 'reset'] },
                },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, message, retryAfterSeconds }' },
          400: { $ref: '#/components/responses/BadRequest' },
          429: { description: 'Cooldown or resend limit reached' },
        },
      },
    },
    '/api/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request password reset OTP. Always returns a generic message.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['email'], properties: { email: { type: 'string' } } },
            },
          },
        },
        responses: { 200: { description: '{ success, message }' } },
      },
    },
    '/api/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Complete password reset with email, OTP, and new password',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'otp', 'newPassword'],
                properties: {
                  email: { type: 'string' },
                  otp: { type: 'string' },
                  newPassword: {
                    type: 'string',
                    minLength: 12,
                    maxLength: 128,
                    description:
                      'Same rules as signup password. Applies to every role, including admin accounts.',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, message }' },
          400: { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Issue new access and refresh tokens',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, user, token, refreshToken }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Current authenticated user and profile',
        security: bearer,
        responses: {
          200: { description: '{ success, user, profile }. Customer profile includes country when set.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      put: {
        tags: ['Users'],
        summary: 'Update own name, avatar, bio, customer country, and provider skills/categories',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  avatar: { type: 'string' },
                  bio: { type: 'string' },
                  country: { type: 'string', description: 'Customer profiles only' },
                  skills: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Provider profiles only',
                  },
                  categories: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 5,
                    items: { type: 'string' },
                    description: 'Provider profiles only',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, user, profile }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/users/{id}/profile': {
      get: {
        tags: ['Users'],
        summary: 'Public profile',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, user, profile, rating, gigs }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/customers/discover': {
      get: {
        tags: ['Discovery'],
        summary: 'Discover providers. Customer only.',
        security: bearer,
        parameters: [
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'budgetMin', in: 'query', schema: { type: 'number' } },
          { name: 'budgetMax', in: 'query', schema: { type: 'number' } },
          { name: 'rating', in: 'query', schema: { type: 'number' } },
          { name: 'online', in: 'query', schema: { type: 'string', enum: ['online', 'offline', 'busy'] } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
        ],
        responses: {
          200: { description: '{ success, providers, total, page }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/search': {
      get: {
        tags: ['Discovery'],
        summary:
          'Public landing search. No auth. `search` matches provider title, bio, skills and category names; `categories` returns the popular categories filtered to the query.',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
        ],
        responses: {
          200: {
            description:
              '{ success, providers: [...discovery provider shape], total, page, categories: [{ id, name, slug, providers }] }',
          },
        },
      },
    },
    '/api/providers/{id}/gigs': {
      get: {
        tags: ['Discovery'],
        summary: 'List a provider gigs',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, gigs }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/provider/change-requests/current': {
      get: {
        tags: ['Provider'],
        summary: 'Current change request for the logged-in approved provider. Returns the open request, or the latest decision when none is open. applying is shown as pending.',
        security: bearer,
        responses: {
          200: { description: '{ success, request } where request is null or { id, providerId, generation, baseRevision, status, proposed, reviewReason, reviewedBy, reviewedAt, submittedAt, appliedAt, history }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      put: {
        tags: ['Provider'],
        summary: 'Resubmit the open corrections request. Body matches the create payload plus generation. generation must be the current corrections generation. One overlapping resubmit wins. The same request id advances generation by one. A pending request is not overwritten.',
        security: bearer,
        responses: {
          200: { description: '{ success, request } with status pending and generation + 1. Live profile is unchanged.' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          409: { description: 'Generation does not match, the request is already pending, or corrections are no longer open.' },
        },
      },
    },
    '/api/provider/change-requests': {
      get: {
        tags: ['Provider'],
        summary: 'List the logged-in provider change requests, newest first. Draft rows are omitted.',
        security: bearer,
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'changes_requested', 'approved', 'rejected'] } },
        ],
        responses: {
          200: { description: '{ success, requests, total, page }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      post: {
        tags: ['Provider'],
        summary: 'Create one pending change request for an approved provider. Body is strict: profile, availability, gigs, and addons operations. At least one change is required. Does not modify live profile, gigs, availability, or add-ons. A second open request returns 409.',
        security: bearer,
        responses: {
          201: { description: '{ success, request }' },
          400: { description: 'Validation failed.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          409: { description: 'An open change request already exists, or a referenced gig, add-on, or proposal file is not owned by this provider.' },
        },
      },
    },
    '/api/provider/change-requests/uploads': {
      post: {
        tags: ['Provider'],
        summary: 'Upload proposal images for an approved provider. Multipart field portfolioImages. Stored as kind change_proposal. Not public and not attached to a live gig until an admin approves a request that references the file ids.',
        security: bearer,
        responses: {
          201: { description: '{ success, files: [{ id, originalName, mimeType, size }] }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/provider/approval/resubmit': {
      post: {
        tags: ['Provider'],
        summary: 'Rejected provider asks for another admin review. Returns the provider to pending.',
        security: bearer,
        responses: {
          200: { description: '{ success, user, changed }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          409: { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
    '/api/provider/dashboard/stats': {
      get: {
        tags: ['Provider'],
        summary: 'Provider dashboard stats',
        security: bearer,
        responses: {
          200: { description: '{ success, stats }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/provider/earnings': {
      get: {
        tags: ['Provider'],
        summary: 'Provider earnings transactions',
        security: bearer,
        responses: {
          200: { description: '{ success } plus earnings payload' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/provider/availability': {
      post: {
        tags: ['Provider'],
        summary: 'Update provider availability',
        security: bearer,
        responses: {
          200: { description: '{ success, profile }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/provider/availability/toggle-online': {
      put: {
        tags: ['Provider'],
        summary: 'Toggle provider online status',
        security: bearer,
        responses: {
          200: { description: '{ success, profile }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/provider/withdraw': {
      post: {
        tags: ['Provider'],
        summary: 'Create a withdrawal request record. No bank payout.',
        security: bearer,
        responses: {
          200: { description: '{ success, transaction }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/provider/addons': {
      get: {
        tags: ['Provider'],
        summary: 'List own add-ons. Optional category filter.',
        security: bearer,
        parameters: [{ name: 'category', in: 'query', schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, addons }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      post: {
        tags: ['Provider'],
        summary: 'Create an add-on for one of the provider categories.',
        security: bearer,
        responses: {
          201: { description: '{ success, addon }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/provider/addons/{id}': {
      put: {
        tags: ['Provider'],
        summary: 'Update an own add-on (name, description, price, category, isActive).',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, addon }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
      delete: {
        tags: ['Provider'],
        summary: 'Archive an own add-on so it stops showing in new agreement requests.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, addon }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/gigs': {
      post: {
        tags: ['Gigs'],
        summary: 'Create gig. Provider only. Multipart supported for portfolio.',
        security: bearer,
        responses: {
          201: { description: '{ success, gig }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/gigs/{id}': {
      get: {
        tags: ['Gigs'],
        summary: 'Public gig detail',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, gig }' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
      put: {
        tags: ['Gigs'],
        summary: 'Update own gig. Provider owner only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, gig }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/conversations': {
      get: {
        tags: ['Conversations'],
        summary: 'List conversations for the authenticated participant',
        security: bearer,
        responses: {
          200: { description: '{ success, conversations }. unreadCount is a map keyed by user id.' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
      post: {
        tags: ['Conversations'],
        summary: 'Start a conversation. Customer only.',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['providerId'],
                properties: { providerId: { type: 'string' }, gigId: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          201: { description: '{ success, conversation }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/messages': {
      get: {
        tags: ['Conversations'],
        summary: 'List messages. Participant only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, messages }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      post: {
        tags: ['Conversations'],
        summary: 'Send a text or file message. Participant only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['content'],
                properties: {
                  type: { type: 'string', enum: ['text'] },
                  content: { type: 'string' },
                },
              },
            },
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['content', 'file'],
                properties: {
                  type: { type: 'string', enum: ['file'] },
                  content: { type: 'string' },
                  file: { type: 'string', format: 'binary' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: '{ success, message }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/read': {
      post: {
        tags: ['Conversations'],
        summary: 'Mark a conversation read for the authenticated participant',
        description:
          'Clears unreadCount for the caller only and removes the thread from the notification popup. Idempotent.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, conversationId, unreadCount, cleared }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/agreement': {
      post: {
        tags: ['Conversations'],
        summary: 'Create agreement. Provider only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          201: { description: '{ success, message }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/agreement/{agreementId}/approve': {
      post: {
        tags: ['Conversations'],
        summary: 'Approve agreement and create project. Customer only.',
        security: bearer,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'agreementId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: '{ success, message, project }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/agreement/{agreementId}/reject': {
      post: {
        tags: ['Conversations'],
        summary: 'Reject agreement. Customer only.',
        security: bearer,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'agreementId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: '{ success, message }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/agreement/{agreementId}/addons': {
      get: {
        tags: ['Conversations'],
        summary:
          'List agreement add-ons, requestable catalog add-ons and price totals. Participant only.',
        security: bearer,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'agreementId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: {
            description:
              '{ success, agreement, available, category, canRequest, canDecide }. agreement.totalPrice = fixedPrice + approved add-ons.',
          },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      post: {
        tags: ['Conversations'],
        summary: 'Request a catalog add-on (addonId) or a custom add-on (name + price). Customer only.',
        security: bearer,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'agreementId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          201: { description: '{ success, message, agreement }. The request stays pending until the provider decides.' },
          400: { description: 'Agreement already finalized, or invalid add-on payload' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/agreement/{agreementId}/addons/{addonRequestId}/decision': {
      post: {
        tags: ['Conversations'],
        summary: 'Approve or reject an add-on request. Provider only. Approving updates the price.',
        security: bearer,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'agreementId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'addonRequestId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: '{ success, message, agreement }' },
          400: { description: 'Add-on request already decided, or agreement finalized' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/conversations/{id}/agreement/{agreementId}/addons/{addonRequestId}': {
      delete: {
        tags: ['Conversations'],
        summary: 'Withdraw a pending add-on request. Customer only.',
        security: bearer,
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'agreementId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'addonRequestId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: '{ success, message, agreement }' },
          400: { description: 'Only pending requests can be withdrawn' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/projects': {
      get: {
        tags: ['Projects'],
        summary: 'List own projects. Query role=customer or role=provider scopes by JWT identity.',
        security: bearer,
        parameters: [
          { name: 'role', in: 'query', required: true, schema: { type: 'string', enum: ['customer', 'provider'] } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: '{ success, projects }. Amount is fixedPrice. Provider name is not included; use providerId.' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/projects/{id}': {
      get: {
        tags: ['Projects'],
        summary: 'Project detail. Participant only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, project, review }. review is null until the customer submits one.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/projects/{id}/fund-escrow': {
      post: {
        tags: ['Projects'],
        summary: 'Create a Razorpay order for fixedPrice plus the ₹99 customer fee. Customer only. Does not lock escrow.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, orderId, razorpayOrderId, keyId, amount, currency, mode }. amount is integer paise for fixedPrice plus ₹99. mode is test or live. keyId is the public Razorpay key id. Does not lock escrow. No key secret.' },
          400: { description: 'Project is not payable, or the customer has no valid Indian mobile number.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/projects/{id}/submit-deliverable': {
      post: {
        tags: ['Projects'],
        summary: 'Submit deliverable files. Provider only. Multipart field files plus message.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['message', 'files'],
                properties: {
                  message: { type: 'string' },
                  files: { type: 'array', items: { type: 'string', format: 'binary' } },
                },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, project }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/projects/{id}/approve-deliverable': {
      post: {
        tags: ['Projects'],
        summary: 'Approve deliverable. Customer only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, project }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/projects/{id}/request-revision': {
      post: {
        tags: ['Projects'],
        summary: 'Request revision. Customer only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, project }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/projects/{id}/dispute': {
      post: {
        tags: ['Projects'],
        summary: 'Open a dispute. Customer or provider participant only.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reason', 'description'],
                properties: {
                  reason: { type: 'string' },
                  description: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: '{ success, dispute, project }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/projects/{id}/review': {
      post: {
        tags: ['Projects'],
        summary: 'Review a completed project. Customer owner only. One review per project.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['rating'],
                properties: {
                  rating: { type: 'integer', minimum: 1, maximum: 5 },
                  comment: { type: 'string', maxLength: 1000 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: '{ success, review }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/payments/create-order': {
      post: {
        tags: ['Payments'],
        summary: 'Create a Razorpay order. Customer only. Amount is fixedPrice + ₹99. Does not lock escrow.',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: { type: 'object', required: ['projectId'], properties: { projectId: { type: 'string' } } },
            },
          },
        },
        responses: {
          200: { description: '{ success, orderId, razorpayOrderId, keyId, amount, currency, mode }, { success, alreadyFunded }, or { success, status: reconciliation_required }. amount is integer paise. mode is test or live. No key secret.' },
          400: { description: 'Ineligible project or missing Indian mobile number. No fake phone is submitted.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/payments/verify-checkout': {
      post: {
        tags: ['Payments'],
        summary: 'Confirm checkout by fetching the stored Razorpay order. Customer only. Escrow funds only after a captured INR payment matches the stored paise, order id, and project. A collected payment whose agreement no longer matches is reconciliation_required and is not marked refunded until the Razorpay refund is confirmed. The browser return is not proof.',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: { type: 'object', required: ['projectId'], properties: { projectId: { type: 'string' } } },
            },
          },
        },
        responses: {
          200: { description: '{ success, funded, status, alreadyProcessed, refundStatus }. funded is true only after server-side capture verification against the unchanged snapshot. reconciliation_required means the payment was collected and escrow was not funded.' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          409: { description: 'Order, amount, currency, or project association does not match. Escrow is not locked.' },
        },
      },
    },
    '/api/payments/razorpay/webhook': {
      post: {
        tags: ['Payments'],
        summary: 'Razorpay server webhook. Verify X-Razorpay-Signature as hex HMAC-SHA256 of the raw body with the webhook secret. payment.captured and order.paid recheck the payment before locking escrow. refund.processed applies a refund only when the fetched refund amount matches the stored project paise. Register this URL in the Razorpay dashboard for the same mode as RAZORPAY_MODE. Not configured by this repository.',
        parameters: [
          { name: 'x-razorpay-signature', in: 'header', required: true, schema: { type: 'string' } },
          { name: 'x-razorpay-event-id', in: 'header', required: false, schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'Signature valid and the event was processed or safely ignored. Duplicate done events also return 200.' },
          400: { description: 'Payments disabled, missing or invalid signature, or malformed JSON. No escrow change.' },
          500: { description: 'Processing failed and Razorpay should retry. A retry reconciles without a second escrow or a second refund.' },
        },
      },
    },
    '/api/transactions/me': {
      get: {
        tags: ['Payments'],
        summary: 'Own payment/escrow transactions. No projectTitle or providerName; join via projectId.',
        security: bearer,
        responses: {
          200: { description: '{ success, transactions }' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/escrow/release': {
      post: {
        tags: ['Payments'],
        summary: 'Release locked escrow. Customer only. Project must be delivered.',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: { type: 'object', required: ['projectId'], properties: { projectId: { type: 'string' } } },
            },
          },
        },
        responses: {
          200: { description: '{ success, project }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/categories': {
      get: {
        tags: ['Categories'],
        summary: 'List active categories from the database. Public.',
        responses: {
          200: { description: '{ success, categories: [{ id, name, slug, isActive, isSystem }] }' },
        },
      },
    },
    '/api/gallery/projects': {
      get: {
        tags: ['Gallery'],
        summary:
          'List published gallery projects with category, title search, provider, liked, page and limit filters. Optional bearer auth adds the customer likedByMe state.',
        parameters: [
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'provider', in: 'query', schema: { type: 'string' } },
          { name: 'liked', in: 'query', schema: { type: 'boolean' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 24 } },
        ],
        responses: {
          200: {
            description:
              '{ success, projects: [{ id, title, description, liveUrl, categories, thumbnail, provider, providerUnavailable, likesCount, likedByMe, status, featured, displayOrder, createdAt, updatedAt }], total, page, pageSize, hasMore }',
          },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/gallery/projects/{id}': {
      get: {
        tags: ['Gallery'],
        summary: 'Get one published gallery project. Unpublished projects return 404 to everyone except admins.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, project }' },
          404: { description: 'Gallery project not found' },
        },
      },
    },
    '/api/gallery/projects/{id}/like': {
      post: {
        tags: ['Gallery'],
        summary: 'Like a published gallery project as the authenticated customer. Idempotent.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, projectId, liked: true, likesCount }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { description: 'Project is missing or unpublished' },
        },
      },
      delete: {
        tags: ['Gallery'],
        summary: 'Remove the authenticated customer like. Idempotent.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, projectId, liked: false, likesCount }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/gallery/liked': {
      get: {
        tags: ['Gallery'],
        summary: 'List the authenticated customer liked, published projects.',
        security: bearer,
        responses: {
          200: { description: '{ success, projects, total, page, pageSize, hasMore }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/gallery/projects': {
      get: {
        tags: ['Gallery'],
        summary: 'List all gallery projects including unpublished, with status, category, provider, search and pagination filters.',
        security: bearer,
        responses: {
          200: { description: '{ success, projects, total, page, pageSize, hasMore }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      post: {
        tags: ['Gallery'],
        summary:
          'Create a gallery project. Requires title, http(s) liveUrl, categories, and an existing available providerId; optional thumbnailFileId, description, status, featured and displayOrder.',
        security: bearer,
        responses: {
          201: { description: '{ success, project }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/gallery/projects/{id}': {
      get: {
        tags: ['Gallery'],
        summary: 'Get one gallery project including unpublished state.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, project }' },
          404: { description: 'Gallery project not found' },
        },
      },
      put: {
        tags: ['Gallery'],
        summary: 'Update gallery project fields. Send thumbnailFileId: null to remove the thumbnail.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, project }' },
          400: { $ref: '#/components/responses/BadRequest' },
        },
      },
      delete: {
        tags: ['Gallery'],
        summary: 'Delete a gallery project, its likes, and its thumbnail file.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, deleted: true, id }' },
          404: { description: 'Gallery project not found' },
        },
      },
    },
    '/api/admin/gallery/projects/{id}/status': {
      patch: {
        tags: ['Gallery'],
        summary: 'Publish or unpublish a gallery project.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: { status: { type: 'string', enum: ['published', 'unpublished'] } },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, changed, project }' },
        },
      },
    },
    '/api/admin/gallery/uploads/thumbnail': {
      post: {
        tags: ['Gallery'],
        summary: 'Upload an image thumbnail (multipart field "thumbnail", max 8 MB) for a gallery project.',
        security: bearer,
        responses: {
          201: { description: '{ success, file: { id, originalName, mimeType, size, url } }' },
          400: { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
    '/api/admin/gallery/providers': {
      get: {
        tags: ['Gallery'],
        summary: 'Search existing providers by name, email, or provider ID for gallery assignment.',
        security: bearer,
        responses: {
          200: { description: '{ success, providers: [{ id, name, email, avatar, providerApprovalStatus, isBanned, available }] }' },
        },
      },
    },
    '/api/admin/gallery/stats': {
      get: {
        tags: ['Gallery'],
        summary: 'Gallery totals for the admin dashboard.',
        security: bearer,
        responses: {
          200: { description: '{ success, stats: { total, published, unpublished, likes, featured } }' },
        },
      },
    },
    '/api/landing': {
      get: {
        tags: ['Landing'],
        summary:
          'Public landing payload: active categories with unique provider counts/subtitles and top 15 UNIQUE popular providers (discover rating rank), each with newest active gig for the card.',
        responses: {
          200: {
            description:
              '{ success, categories: [{ id, name, slug, providers, subtitle, gigs, ... }], popularServices: [{ id, providerId, title, category, provider, rating, reviewsCount, startingPrice, tags, coverImage, ... }] }',
          },
        },
      },
    },
    '/api/admin/stats': {
      get: {
        tags: ['Admin'],
        summary: 'Admin stats',
        security: bearer,
        responses: {
          200: { description: '{ success, stats }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/conversations': {
      get: {
        tags: ['Admin'],
        summary:
          'Admin inbox: all conversations newest activity first. Optional q (participant name/email or last message), page, limit. Each item carries unread (unread messages in that thread).',
        security: bearer,
        parameters: [
          { name: 'q', in: 'query', required: false, schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          200: { description: '{ success, conversations, total, page, pageSize }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/conversations/unread-count': {
      get: {
        tags: ['Admin'],
        summary: 'Platform-wide unread message count for the admin bell and sidebar badge',
        security: bearer,
        responses: {
          200: { description: '{ success, unreadCount }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/users': {
      get: {
        tags: ['Admin'],
        summary: 'List users. Optional role=customer|provider, q, isBanned, approval=pending|approved|rejected|legacy, page.',
        security: bearer,
        parameters: [
          { name: 'role', in: 'query', required: false, schema: { type: 'string', enum: ['customer', 'provider'] } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'isBanned', in: 'query', schema: { type: 'boolean' } },
          { name: 'approval', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'rejected', 'legacy'] } },
          { name: 'page', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          200: { description: '{ success, users, total, page }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/projects': {
      get: {
        tags: ['Admin'],
        summary: 'List all projects',
        security: bearer,
        responses: {
          200: { description: '{ success, projects }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/escrows': {
      get: {
        tags: ['Admin'],
        summary: 'List escrows',
        security: bearer,
        responses: {
          200: { description: '{ success, escrows }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/leakage-logs': {
      get: {
        tags: ['Admin'],
        summary: 'List leakage logs without raw content',
        security: bearer,
        responses: {
          200: { description: '{ success, logs }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/disputes': {
      get: {
        tags: ['Admin'],
        summary: 'List disputes',
        security: bearer,
        parameters: [{ name: 'status', in: 'query', schema: { type: 'string', enum: ['open', 'in_review', 'resolved'] } }],
        responses: {
          200: { description: '{ success, disputes }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/settings': {
      get: {
        tags: ['Admin'],
        summary: 'Get platform settings',
        security: bearer,
        responses: {
          200: { description: '{ success, settings }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      put: {
        tags: ['Admin'],
        summary: 'Update platform fee/gst/maintenance',
        security: bearer,
        responses: {
          200: { description: '{ success, settings }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/disputes/{id}/resolve': {
      post: {
        tags: ['Admin'],
        summary: 'Resolve dispute. refund=true refunds the full locked project amount once. split is rejected.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, dispute }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/providers/{id}/approve': {
      post: {
        tags: ['Admin'],
        summary: 'Approve a pending or rejected provider. Repeated calls do not send another approval email.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, user, changed }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
          409: { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
    '/api/admin/providers/{id}/reject': {
      post: {
        tags: ['Admin'],
        summary: 'Reject a pending provider. Body: { reason }.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, user, changed }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
          409: { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
    '/api/admin/provider-change-requests': {
      get: {
        tags: ['Admin'],
        summary: 'List provider profile change requests. Optional status is pending, changes_requested, approved, or rejected. Draft rows are omitted.',
        security: bearer,
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'changes_requested', 'approved', 'rejected'] } },
        ],
        responses: {
          200: { description: '{ success, requests, total, page, pageSize }. Each request includes providerName, providerEmail, and providerApprovalStatus.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/provider-change-requests/{id}': {
      get: {
        tags: ['Admin'],
        summary: 'Compare the approved provider, profile, gigs, and add-ons with one proposal. Proposal files stay on the request until approval.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, request, provider, current }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/admin/provider-change-requests/{id}/approve': {
      post: {
        tags: ['Admin'],
        summary: 'Apply one pending change request. Body: { generation }. Generation must match. A repeated approve of an already approved request returns changed:false and does not write again. Approval does not change providerApprovalStatus. Email failure does not roll back the decision.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, request, changed }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
          409: { description: 'The generation is stale, the request is not pending, or another review already claimed it.' },
        },
      },
    },
    '/api/admin/provider-change-requests/{id}/reject': {
      post: {
        tags: ['Admin'],
        summary: 'Reject a pending change request. Body: { generation, reason }. Live profile data is unchanged. A repeated reject returns changed:false.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, request, changed }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
          409: { description: 'The generation is stale or the request is not pending.' },
        },
      },
    },
    '/api/admin/provider-change-requests/{id}/corrections': {
      post: {
        tags: ['Admin'],
        summary: 'Ask the provider to correct a pending change request. Body: { generation, reason }. Live profile data is unchanged. The provider resubmits the same request.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, request, changed }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
          409: { description: 'The generation is stale or the request is not pending.' },
        },
      },
    },
    '/api/admin/users/{id}/ban': {
      put: {
        tags: ['Admin'],
        summary: 'Ban or unban a user',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, user }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/users/{id}': {
      get: {
        tags: ['Admin'],
        summary: 'Admin user detail with profile, gigs, and projects',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, user, profile, gigs, projects }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          404: { $ref: '#/components/responses/NotFound' },
        },
      },
    },
    '/api/admin/projects/{id}': {
      get: {
        tags: ['Admin'],
        summary: 'Admin project detail with escrow, transactions, and disputes',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, project, escrow, transactions, disputes }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/projects/{id}/force-release': {
      post: {
        tags: ['Admin'],
        summary: 'Admin force-release of locked escrow. Idempotent if already released.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, escrow, project, alreadyProcessed, net }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/transactions': {
      get: {
        tags: ['Admin'],
        summary: 'List transactions with type/status filters and pagination',
        security: bearer,
        responses: {
          200: { description: '{ success, transactions, total, page }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/withdrawals': {
      get: {
        tags: ['Admin'],
        summary: 'List provider withdrawal records. Status is the stored transaction status; no payout processor.',
        security: bearer,
        responses: {
          200: { description: '{ success, withdrawals, total, page }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/categories': {
      get: {
        tags: ['Admin'],
        summary: 'List persisted categories including inactive',
        security: bearer,
        responses: {
          200: { description: '{ success, categories }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      post: {
        tags: ['Admin'],
        summary: 'Create a category',
        security: bearer,
        responses: {
          201: { description: '{ success, category }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          409: { description: 'Duplicate category' },
        },
      },
    },
    '/api/admin/categories/{id}': {
      put: {
        tags: ['Admin'],
        summary: 'Update category name or isActive. System names cannot be renamed.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, category }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
      delete: {
        tags: ['Admin'],
        summary: 'Delete a non-system category that is not referenced',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, deleted }' },
          400: { $ref: '#/components/responses/BadRequest' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/audit-logs': {
      get: {
        tags: ['Admin'],
        summary: 'List admin audit logs',
        security: bearer,
        responses: {
          200: { description: '{ success, logs, total, page }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/payment-reviews': {
      get: {
        tags: ['Admin'],
        summary: 'List Razorpay orders and refunds that still need review. Admin only. Does not mark anything paid or refunded.',
        security: bearer,
        parameters: [{ name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } }],
        responses: {
          200: { description: '{ success, reviews, total, page, pageSize }. Each review includes gateway, razorpayMode, reasons, and refunds. replacementEligible is false. The list does not call Razorpay.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/payment-reviews/{orderId}/reconcile': {
      post: {
        tags: ['Admin'],
        summary: 'Fetch the Razorpay order and settle it with the same escrow rules. Admin only. Request fields cannot mark an order paid.',
        security: bearer,
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, outcome, funded, status, resolved }. outcome is a category such as funded, pending, or create_uncertain.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          409: { description: 'Gateway order, amount, currency, or project association did not match. Escrow was not funded.' },
        },
      },
    },
    '/api/admin/payment-reviews/{orderId}/refunds/reconcile': {
      post: {
        tags: ['Admin'],
        summary: 'Fetch one Razorpay refund by its stored or dashboard refund id. Admin only. Pending and failed results are not completed refunds. This route does not create a new refund.',
        security: bearer,
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { refundId: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, outcome, resolved, refundStatus, message }. resolved is true only after Razorpay reports processed for the expected amount and currency.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/admin/payment-reviews/{orderId}/refunds/replace': {
      post: {
        tags: ['Admin'],
        summary: 'Refuse a second refund id. Razorpay retries the existing refund id. Admin only. A new refund id is not created.',
        security: bearer,
        parameters: [{ name: 'orderId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['kind'],
                properties: { kind: { type: 'string', enum: ['full', 'split'] } },
              },
            },
          },
        },
        responses: {
          200: { description: '{ success, merchantRefundId, previousRefundId, amountPaise, kind }. The new id is pending until dispute resolution sends it.' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
          409: { description: 'The previous refund is not a confirmed failure, or a pending or successful refund already exists.' },
        },
      },
    },
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List the authenticated user\'s notifications',
        security: bearer,
        responses: {
          200: { description: '{ success, notifications, total, unreadCount, page }' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/notifications/unread-count': {
      get: {
        tags: ['Notifications'],
        summary: 'Unread notification count for the authenticated user',
        security: bearer,
        responses: {
          200: { description: '{ success, unreadCount }' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/notifications/read-all': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark all of the authenticated user\'s notifications read',
        security: bearer,
        responses: {
          200: { description: '{ success, updated }' },
          401: { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/api/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark one of the authenticated user\'s notifications read',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '{ success, notification }' },
          401: { $ref: '#/components/responses/Unauthorized' },
          403: { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
  },
};
