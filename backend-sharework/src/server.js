import { createServer } from 'node:http';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './config/db.js';
import { closeSocket, initSocket } from './config/socket.js';
import { startSocketRestrictionSweep } from './config/socketRegistry.js';
import { createApp } from './app.js';
import { recoverFirstContactEmails } from './services/firstContactEmail.service.js';
import { ensureDefaultAdmin } from './services/adminSeed.service.js';
import {
  recoverResumedConversationEmails,
  replayRecentResumedMessages,
} from './services/resumedConversationEmail.service.js';
import { recoverConnectionRequestEmails } from './services/connectionRequestEmail.service.js';
import { recoverProviderApprovalNotices } from './services/providerApprovalNotice.service.js';
import { recoverApplyingChangeRequests } from './services/providerChangeRequest.service.js';
import { recoverProviderOnlineEmails } from './services/providerOnlineEmail.service.js';
import { recoverModerationAlerts } from './services/moderationAlert.service.js';
import { resolveDueIncidents, startModerationSweep } from './services/moderationCase.service.js';
import { redactSecrets } from './utils/redact.js';

const app = createApp();
const httpServer = createServer(app);
const SHUTDOWN_TIMEOUT_MS = 10_000;

initSocket(httpServer);

let isShuttingDown = false;

const shutdown = (signal) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`Received ${signal}. Starting graceful shutdown.`);

  httpServer.close(async () => {
    try {
      await closeSocket();
      await disconnectDb();
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', redactSecrets(error.message));
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();
};

const start = async () => {
  try {
    await connectDb();
    
    try {
      await ensureDefaultAdmin();
    } catch (error) {
      console.error('Admin seeding failed:', redactSecrets(error.message));
    }

    try {
      await recoverFirstContactEmails();
    } catch {
      console.error('First-contact recovery failed');
    }

    try {
      await recoverResumedConversationEmails();
    } catch {
      console.error('Resumed-conversation recovery failed');
    }

    try {
      await replayRecentResumedMessages();
    } catch {
      console.error('Resumed-conversation startup replay failed');
    }

    try {
      await recoverConnectionRequestEmails();
    } catch {
      console.error('Connection-request email recovery failed');
    }

    try {
      await recoverProviderApprovalNotices();
    } catch {
      console.error('Provider approval notice recovery failed');
    }

    try {
      await recoverApplyingChangeRequests();
    } catch {
      console.error('Provider profile change recovery failed');
    }

    try {
      await recoverProviderOnlineEmails();
    } catch {
      console.error('Provider-online email recovery failed');
    }

    try {
      await resolveDueIncidents();
    } catch {
      console.error('Moderation sweep recovery failed');
    }

    try {
      await recoverModerationAlerts();
    } catch {
      console.error('Moderation alert recovery failed');
    }

    startModerationSweep();
    startSocketRestrictionSweep();

    httpServer.listen(env.PORT, '0.0.0.0', () => {
      console.log(`ShareWork backend listening on port ${env.PORT}`);
      console.log(`Razorpay mode ${env.RAZORPAY_MODE} payments ${env.PAYMENTS_ENABLED ? 'enabled' : 'disabled'}`);
    });
  } catch (error) {
    console.error('Failed to start server:', redactSecrets(error.message));
    process.exit(1);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  console.error('Unhandled rejection:', redactSecrets(message));
  shutdown('unhandledRejection');
});

start();
