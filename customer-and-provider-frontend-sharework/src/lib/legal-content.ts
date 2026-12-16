/**
 * Company legal documents and FAQ content.
 *
 * Structured copy for the /faq, /privacy and /terms routes.
 * Contact-safety wording follows the implemented chat moderation workflow.
 *
 * LEGAL REVIEW REQUIRED before production:
 * The provider commission is 10% of the project amount plus 18% GST on the fee.
 * Earlier 5% wording has been corrected; PLATFORM_FEE_PERCENT still drives it. The ₹99 customer
 * fee wording is an intention, not a claim that it is universally non-refundable.
 * Do not treat either text as approved until the owner and counsel sign off.
 */

export const SUPPORT_EMAIL = "support@thesharework.com";

export interface LegalBlock {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDoc {
  title: string;
  updated: string;
  intro?: string;
  sections: LegalBlock[];
  acceptance?: string;
}

export interface FaqEntry {
  question: string;
  answer: string[];
}

export const FAQ_ITEMS: FaqEntry[] = [
  {
    question: "What is Sharework?",
    answer: [
      "ShareWork is a marketplace where you hire vetted technologists for websites, apps, AI and tech support at fixed prices, with payment protected in escrow.",
    ],
  },
  {
    question: "How does escrow work?",
    answer: [
      "You pay before work starts. ShareWork holds the money safely and releases it to the technologist only when you approve the work.",
      "If you do not approve the delivery, the issue is reviewed under the refund and dispute process below.",
    ],
  },
  {
    question: "How fast can I get help?",
    answer: [
      "Hourly tech talent is available within minutes. Larger projects start after you agree the scope and fund escrow.",
    ],
  },
  {
    question: "Can I hire someone full time?",
    answer: [
      "Yes. You can hire full-time tech staff on a monthly basis, or hire by the hour or by the project.",
    ],
  },
  {
    question: "How are technologists vetted?",
    answer: [
      "Every provider completes an identity check, a skill review and a portfolio review before listing. This confirms who they are and what they have built; it is not a guarantee of project outcomes.",
    ],
  },
  {
    question: "What are the fees?",
    answer: [
      "For Clients: Registration and posting are free. You pay the project amount plus the platform fee shown at checkout.",
      "For Experts: One-time Rs. 49 for verification and lifetime listing, plus a 10% platform fee and 18% GST on that fee. No monthly fees.",
    ],
  },
  {
    question: "Is Rs. 49 refundable?",
    answer: [
      "No. Rs. 49 is non-refundable once verification is started. It is for verifying your profile and lifetime access.",
    ],
  },
  {
    question: "How does payment work? Is it safe?",
    answer: [
      "Payment is held in escrow. The client pays into ShareWork escrow, the expert delivers, the client approves, and ShareWork releases the project amount after deducting the 10% platform fee and 18% GST on that fee. The customer platform fee is shown at checkout.",
      "Payments run through a secure payment gateway.",
    ],
  },
  {
    question: "What if I am not satisfied?",
    answer: [
      "Raise an issue within the review window shown on your order, with reasons. The technologist can respond and fix it.",
      "If it is still unresolved, the ShareWork team reviews the chat, scope and delivery and decides on a full refund, partial refund or release of payment.",
    ],
  },
  {
    question: "When do technologists get paid?",
    answer: [
      "After the client approves the work, or after the review window closes, the payout is processed to the technologist's bank account or UPI.",
    ],
  },
  {
    question: "Can companies hire teams or get GST invoices?",
    answer: [
      "Yes. ShareWork for Business offers vetted teams, managed delivery and procurement-ready billing including GST invoices. Use the Talk to us form on the business page to start.",
    ],
  },
  {
    question: "Who owns the work?",
    answer: [
      "After full payment through escrow, ownership of the custom work passes to the client. Bespoke contract terms can be agreed for business engagements.",
    ],
  },
  {
    question: "Is my idea confidential?",
    answer: [
      "Only share what you are comfortable sharing in the project brief. Business engagements can include an NDA and clear data handling terms. Do not post trade secrets in public areas.",
    ],
  },
  {
    question: "How do I raise a grievance?",
    answer: [
      `Email ${SUPPORT_EMAIL} with your account email, project or order ID, what happened and the outcome you are asking for. We acknowledge every complaint within 48 hours and aim to resolve it within one month.`,
    ],
  },
  {
    question: "Can I share my phone number or email with Client/Expert?",
    answer: [
      "No. Phone numbers, email addresses, WhatsApp details, personal social handles, prohibited contact links, UPI or payment identifiers, and requests to pay outside Sharework are not allowed.",
      "Keep the conversation on Sharework chat. Pay only through Sharework escrow. An ordinary project or documentation link, a project ID, or an unrelated number is not automatically a violation.",
    ],
  },
  {
    question: "What happens if someone shares contact details or asks for direct payment?",
    answer: [
      "A qualifying message can be rejected before it is delivered. The conversation can be blocked. Both the Client and the Provider can be placed on a temporary safety hold while that incident is assessed.",
      "A temporary hold is a precaution. It is not a finding that both people committed the violation. Each person's own messages are reviewed separately.",
      "A clear phone number, email address, or supported UPI identifier shared in chat can permanently block the sender. A contact request, a prohibited contact link, or a direct-payment phrase can restrict the chat and start the hold. Those events do not, by themselves, permanently block an account.",
      "A person with no independent violation is restored within 24 hours, or sooner when the result is already clear. Restoring an account does not reopen the conversation. If the evidence is unclear, neither account is permanently blocked for that reason. The holds end by the 24-hour deadline and the conversation can stay blocked for review.",
      `This does not automatically forfeit the Rs. 49 fee, remove a verification badge, or hold escrow funds. For support or an appeal, email ${SUPPORT_EMAIL}.`,
    ],
  },
  {
    question: "Is Sharework responsible for project quality or delays?",
    answer: [
      "No. Sharework is only a platform to connect. We don't do the tech work ourselves. Quality, deadline, bugs, testing is between Client and Expert. Please check portfolio and use milestone payments. Our liability is limited to the Rs. 49 registration fee or the 10% platform fee.",
    ],
  },
  {
    question: "What does Verified Expert mean?",
    answer: [
      "Verified means Expert passed our basic ID and portfolio check. It does not guarantee their work quality. It is not our employment.",
    ],
  },
  {
    question: "What is your refund policy for projects?",
    answer: [
      "LEGAL REVIEW REQUIRED. A project refund, when approved by Sharework, is the full project price held in escrow, or no project refund. The ₹99 customer platform fee is intended to stay with Sharework and is not part of that escrow refund. This treatment is subject to applicable law and is not a guarantee. A dispute does not automatically refund money. Raise the dispute within the review window shown on your order, with proof from on-platform chat only. Off-platform chat proof is not accepted.",
    ],
  },
  {
    question: "How to contact support?",
    answer: [`Email: ${SUPPORT_EMAIL} - We respond within 24 hours.`],
  },
];

export const PRIVACY_POLICY: LegalDoc = {
  title: "Privacy Policy",
  updated: "Last updated October 2026",
  sections: [
    {
      heading: "1. Who We Are",
      paragraphs: [
        "Sharework is a Marketplace for Tech Partners. We connect Clients who have Ideas with Verified Experts for AI, Chatbot, Website/App and IT Support. This Privacy Policy explains how we collect and use your data.",
      ],
    },
    {
      heading: "2. What Data We Collect",
      paragraphs: ["We collect only minimal data required to run the marketplace:"],
      bullets: [
        "Name, Email, Phone Number",
        "Business Name (if any)",
        "Profile Photo, Skills, Portfolio (for Providers)",
        "Project Details you post",
        "IP Address, Device Info, Browser Type",
        "Chat messages between Client and Expert on platform",
      ],
    },
    {
      heading: "We DO NOT collect or store",
      bullets: [
        "Card numbers, CVV, or OTP. Payments are handled by the secure payment gateway.",
        "Raw UPI values, raw phone numbers, or raw email addresses from a blocked chat message. A safety record may keep a redacted snippet instead.",
        "Passwords in plain text. Passwords are stored in protected form.",
      ],
    },
    {
      heading: "3. How We Use Your Data",
      bullets: [
        "To create your account and verify Providers (Rs. 49 registration)",
        "To show Provider profiles to Clients and vice versa",
        "To facilitate communication, contracts and Escrow payments (10% commission)",
        "To provide support and resolve disputes",
        "To improve platform and prevent fraud",
        "To send project updates, payment alerts (you can opt-out of marketing)",
        "To detect prohibited contact sharing, off-platform payment attempts, fraud, and abuse in chat",
      ],
    },
    {
      heading: "Chat safety records",
      paragraphs: [
        "When chat safety rejects a qualifying message, the original message is not saved as a normal chat message and the raw contact text is not kept in the safety log.",
        "A safety incident may keep the incident and conversation identifiers, the Client and Provider identifiers and roles, the rule category, the time, the automatic action and later account status, a redacted evidence snippet, and the decision, restoration, notification, and appeal or override history.",
        "Incident evidence is limited to Admin access. Opening that evidence is written to the Admin audit log.",
        "A deletion period for these safety records has not been set. They are not the same as ordinary project chat, and the three-year chat period below does not by itself delete them.",
      ],
    },
    {
      heading: "4. Sharing of Data",
      paragraphs: ["We do not sell your data.", "We share data only with:"],
      bullets: [
        "Clients/Experts - Only information visible on profile and project posts",
        "Payment Gateway - To process Escrow payments",
        "Service Providers - Hosting (AWS), Email, Analytics - bound by confidentiality",
        "Law Enforcement - If required by law or court order",
      ],
    },
    {
      heading: "",
      paragraphs: ["We will never sell your data to advertisers."],
    },
    {
      heading: "5. Cookies",
      paragraphs: [
        "We use cookies to keep you logged in, remember preferences and understand platform usage. You can disable cookies in browser settings, but some features may not work.",
      ],
    },
    {
      heading: "6. Data Security",
      paragraphs: ["We keep your data safe with:"],
      bullets: [
        "SSL/HTTPS encryption",
        "Encrypted passwords",
        "Secure servers in India",
        "Access controls and firewalls",
      ],
    },
    {
      heading: "",
      paragraphs: [
        "Even though we take all reasonable steps, no internet transmission is 100% secure. We follow reasonable security practices as required by law.",
      ],
    },
    {
      heading: "7. Data Retention",
      bullets: [
        "Account data: Till you delete your account + 180 days",
        "Project chat and deliverables: 3 years for dispute resolution. This period does not set a deletion date for chat safety incident records.",
        "Transaction logs: 8 years as required by law",
        `You can request deletion of your account via ${SUPPORT_EMAIL}`,
      ],
    },
    {
      heading: "8. Your Rights",
      paragraphs: ["You have right to:"],
      bullets: [
        "Access your data",
        "Correct inaccurate data",
        "Request deletion of account",
        "Withdraw consent (but you may not be able to use platform)",
        "Raise grievance",
      ],
    },
    {
      heading: "",
      paragraphs: [`To exercise rights, email us at ${SUPPORT_EMAIL}`],
    },
    {
      heading: "9. Children's Privacy",
      paragraphs: [
        "Platform is not for children under 18 years. We do not knowingly collect data of minors.",
      ],
    },
    {
      heading: "10. Third-Party Links",
      paragraphs: [
        "Platform may contain links to third-party websites (Expert portfolio links). We are not responsible for their privacy practices.",
      ],
    },
    {
      heading: "11. Contact & Grievance",
      paragraphs: [
        "For any privacy concern, data deletion or grievance:",
        `Email: ${SUPPORT_EMAIL}`,
        "We will respond within 24 hours and resolve within 15 days.",
      ],
    },
    {
      heading: "12. Changes to Policy",
      paragraphs: [
        "We may update this Privacy Policy. Continued use after update means acceptance. We will notify via email for major changes.",
      ],
    },
  ],
  acceptance:
    'By clicking "Register" and using Sharework, you consent to collection and use of data as per this Privacy Policy and our Terms (Rs. 49 one-time for Providers and 10% per project).',
};

export const TERMS_AND_CONDITIONS: LegalDoc = {
  title: "Terms and Conditions",
  updated: "Last updated October 2026",
  sections: [
    {
      heading: "1. About Sharework",
      paragraphs: [
        "Sharework is a Marketplace for Tech Partners. We connect Clients who have Ideas with Verified Experts for AI, Chatbot, Website/App and IT Support. We provide a platform to connect people. We do not do the tech work ourselves. The work contract is between Client and Expert. We are an intermediary platform.",
      ],
    },
    {
      heading: "2. Fees",
      paragraphs: ["For Clients:"],
      bullets: [
        "Registration: FREE",
        "Posting Project: FREE",
        "You pay only the project amount you agree with Expert.",
      ],
    },
    {
      heading: "",
      paragraphs: ["For Providers / Experts:"],
      bullets: [
        "Registration Fee: Flat Rs. 49 one-time. For verification, profile listing and lifetime access to get projects. This fee is non-refundable once verification is started.",
        "Commission: Flat 10% on each project payment. Example: Project is Rs. 10,000. Our fee is Rs. 1,000. You get Rs. 9,000.",
      ],
    },
    {
      heading: "",
      paragraphs: ["No other fees. No monthly fees. No hidden charges."],
    },
    {
      heading: "3. Strict No Contact Sharing & No Off-Platform Payment Policy - MOST IMPORTANT",
      paragraphs: [
        "To protect both Clients and Providers and to maintain platform safety:",
      ],
      bullets: [
        "a) Clients and Providers must not share personal contact details or arrange payment outside Sharework. This includes a phone number, WhatsApp details, an email address, a personal social handle such as Instagram or LinkedIn, a prohibited contact link, a UPI or payment identifier, and a request to scan or share a QR code or to pay off the platform.",
        "An ordinary project or documentation link, a project ID, or an unrelated number is not automatically a violation.",
        "b) Communication must stay on Sharework chat. Project payments must go through Sharework Secure Escrow.",
        "c) If a message matches a safety rule, it can be rejected before delivery. The conversation can be blocked. Both the Client and the Provider can be placed on an immediate temporary safety hold while that incident is assessed. The hold is a precaution. It is not, by itself, a finding that both people committed the violation. Each person's own messages and evidence are assessed separately.",
        "d) A participant with no independent qualifying violation is restored within 24 hours, or earlier when the result is already clear. Restoring an account does not reopen the conversation.",
        "e) A clear share of a phone number, email address, or supported UPI identifier can permanently block the sender, whether the sender is the Client or the Provider. A contact request, a prohibited contact link, or a direct-payment phrase can reject the message, block the chat, and start the temporary hold. Those events do not, by themselves, permanently block an account. If both people independently break a rule, each event can receive its own outcome.",
        "f) Unclear evidence does not automatically become a permanent block. In that case the temporary holds are removed by the 24-hour deadline, the conversation can stay blocked, and the incident is kept for exception or appeal review.",
        `g) The chat safety system does not automatically forfeit the Rs. 49 fee, remove a verification badge, hold escrow funds, or collect the Rs. 50,000 amount in Clause 4. Support and appeals: ${SUPPORT_EMAIL}.`,
      ],
    },
    {
      heading: "4. Rules for Providers",
      bullets: [
        "Paying Rs. 49 does not mean auto-verified. You must submit real details and real portfolio.",
        "If you submit fake details, Rs. 49 will not be refunded and account will be banned.",
        "If you meet a Client on Sharework, you cannot take them outside Sharework for 12 months. A breach can lead to a permanent ban and a claimed penalty of Rs. 50,000. The chat safety system in Clause 3 does not automatically collect that amount.",
        "No pirated software or copied code.",
      ],
    },
    {
      heading: "5. Payments & Escrow",
      paragraphs: [
        "All project payments must go through Sharework Secure Escrow.",
        "LEGAL REVIEW REQUIRED. Client pays the project price plus a ₹99 platform fee. Escrow holds only the project price. Expert starts work after escrow is locked. After client approval, the provider amount is released minus the provider fee and GST shown in the product. The ₹99 fee is intended to stay with Sharework and is not part of an escrow refund. This wording needs legal approval before production.",
        "Direct payment outside Sharework is a violation and follows Clause 3.",
      ],
    },
    {
      heading: "6. Refunds",
      bullets: [
        "Rs. 49 Registration Fee: Non-refundable.",
        "LEGAL REVIEW REQUIRED. Project payment: an approved refund is the full escrow project price or no project refund. The ₹99 platform fee is intended to remain with Sharework and is not included in that refund. This is subject to applicable law and is not a guarantee of enforceability.",
        "Disputes must be raised within 7 days with proof from on-platform chat only. Off-platform chat proof will not be accepted.",
      ],
    },
    {
      heading: "7. Ownership of Work",
      paragraphs: ["After full payment via Escrow, all custom work belongs to Client."],
    },
    {
      heading: "8. What You Cannot Do",
      paragraphs: [
        "You cannot post illegal, abusive, fake, virus, hacking tools, or content that harms others. You cannot post content that belongs to someone else without permission. We can remove that content and restrict the account. Contact sharing and off-platform payment follow Clause 3, including the temporary safety hold and any later permanent block.",
      ],
    },
    {
      heading: "9. Data & Security",
      paragraphs: [
        "We collect Name, Email, Phone and project details to run the marketplace. Payments are handled by the secure payment gateway. We do not store card numbers or raw UPI values. Chat safety may keep the redacted records described in the Privacy Policy. We keep data safe with encryption and do not sell it. Chat is checked by an automated system for prohibited contact sharing and off-platform payment.",
      ],
    },
    {
      heading: "10. Project Quality - Important",
      paragraphs: [
        "Sharework is only a marketplace to connect Client and Expert. We do not provide tech services ourselves.",
      ],
      bullets: [
        "We do not guarantee project success, bug-free code, business results, or uptime.",
        "Verified badge means Expert passed our basic ID and portfolio check, not that we guarantee their work.",
        "Quality check, scope, testing is responsibility of Client and Expert. Please check portfolio and use milestone payments.",
        "Platform is provided as is. We are not liable for any loss due to service provided by Expert.",
        "Our maximum liability is limited to the Rs. 49 registration fee or the 10% platform fee for that project.",
      ],
    },
    {
      heading: "11. Contact",
      paragraphs: [
        "For any support or grievance:",
        `Email: ${SUPPORT_EMAIL}`,
        "We will respond within 24 hours and try to resolve within 15 days.",
      ],
    },
    {
      heading: "12. Governing Law",
      paragraphs: [
        "These Terms are governed by laws of India. Courts in Pune will have jurisdiction.",
      ],
    },
    {
      heading: "13. Updates",
      paragraphs: [
        "We may update these Terms. Continued use after update means acceptance. When we register as a company, all accounts will automatically move to new entity.",
      ],
    },
  ],
  acceptance:
    'By clicking "Register", you agree to these Terms including Strict No Contact Sharing Policy and to our Fees - Rs. 49 one-time for Providers and 10% per project.',
};
