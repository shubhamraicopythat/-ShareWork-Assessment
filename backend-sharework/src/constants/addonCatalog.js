/**
 * Fixed add-on catalog per service category, from the ShareWork pricing guide.
 * Admins can add, edit, retire, or delete these rows; providers can only turn a
 * catalog add-on on or off for their own profile. Prices are stored in rupees.
 */
export const ADDON_PRICE_UNITS = Object.freeze([
  'one-time',
  'month',
  'request',
  'post',
  'carousel',
  'reel',
  'pack',
  'test',
  'deployment',
  'incident',
  'employee',
  'candidate',
  'session',
  'hour',
]);

/** Label shown after the price, e.g. "₹1,499/month". */
export const ADDON_PRICE_UNIT_LABELS = Object.freeze({
  'one-time': 'one-time',
  month: 'month',
  request: 'request',
  post: 'post',
  carousel: 'carousel',
  reel: 'reel',
  pack: 'pack',
  test: 'test',
  deployment: 'deployment',
  incident: 'incident',
  employee: 'employee',
  candidate: 'candidate',
  session: 'session',
  hour: 'hour',
});

const row = (category, name, description, price, priceUnit = 'one-time') => ({
  category,
  name,
  description,
  price,
  priceUnit,
});

export const DEFAULT_ADDON_CATALOG = Object.freeze([
  // 01 Website Development
  row('Website Development', 'Extra Page', 'One additional website page', 299),
  row('Website Development', 'Domain', 'Domain registration and DNS setup', 999),
  row('Website Development', 'Hosting', 'Hosting setup for the agreed site', 1499),
  row('Website Development', 'Business Email Setup', 'Business email on the client domain', 499),
  row('Website Development', 'Payment Gateway', 'Payment gateway integration', 1499),
  row('Website Development', 'Logo', 'Logo design for the website', 799),
  row('Website Development', 'Content Writing (per page)', 'One page of written website content', 199),
  row('Website Development', 'WhatsApp / Instagram Button', 'Chat and social buttons on the site', 199),

  // 02 Mobile App Development
  row('Mobile App Development', 'iOS Version', 'Build the iOS version of the app', 3000),
  row('Mobile App Development', 'Extra Screen', 'One additional app screen', 499),
  row('Mobile App Development', 'OTP Login', 'Mobile OTP login', 99),
  row('Mobile App Development', 'Push Notification', 'Push notification setup', 99),
  row('Mobile App Development', 'Payment Gateway', 'Payment gateway integration', 199),
  row('Mobile App Development', 'App Publishing', 'Store listing and publishing', 499),
  row('Mobile App Development', 'Admin Panel', 'Admin panel for the app', 4999),
  row('Mobile App Development', 'Maintenance', 'Routine app updates and checks', 999, 'month'),

  // 03 UI/UX Design
  row('UI/UX Design', 'Extra Screen', 'One additional screen design', 399),
  row('UI/UX Design', 'Clickable Prototype', 'Clickable prototype of the design', 1999),
  row('UI/UX Design', 'Design System', 'Reusable components and styles', 1999),

  // 04 Cloud Services
  row('Cloud Services', 'SSL Setup', 'SSL certificate installation', 499),
  row('Cloud Services', 'Auto Backups', 'Scheduled automatic backups', 999),
  row('Cloud Services', 'Uptime Monitoring', 'Monitoring with alerts', 999),
  row('Cloud Services', 'Website Deployment', 'Deploy the website to the agreed host', 1499),
  row('Cloud Services', 'CI/CD Pipeline', 'Build and deploy pipeline', 2999),
  row('Cloud Services', 'Cost Audit', 'Review and reduce the cloud bill', 2999),
  row('Cloud Services', 'Cloud Migration', 'Move one workload to the cloud', 4999),

  // 05 Cyber & Tech Security
  row('Cyber & Tech Security', 'SSL + Firewall', 'Certificate and firewall rules', 999),
  row('Cyber & Tech Security', 'Security Report', 'Written findings report', 999),
  row('Cyber & Tech Security', 'Malware Removal', 'Remove malware and harden the site', 1999),
  row('Cyber & Tech Security', 'Re-test', 'Re-test the fixes after remediation', 1999),
  row('Cyber & Tech Security', 'Vulnerability Assessment', 'Scan and report for one environment', 4999),
  row('Cyber & Tech Security', 'Penetration Testing', 'Manual testing of one web application', 9999),

  // 06 AI Chatbots
  row('AI Chatbots', 'Extra Language', 'One additional bot language', 999),
  row('AI Chatbots', 'Extra Channel', 'Add the bot to another channel', 999),
  row('AI Chatbots', 'WhatsApp Bot', 'WhatsApp bot setup', 1999),
  row('AI Chatbots', 'CRM Integration', 'Connect the bot to a CRM', 1999),
  row('AI Chatbots', 'Train on Business Data', 'Train the bot on company content', 2999),
  row('AI Chatbots', 'Maintenance', 'Bot monitoring and updates', 999, 'month'),

  // 07 Custom AI Products
  row('Custom AI Products', 'User Login', 'Accounts and login for the product', 999),
  row('Custom AI Products', 'Payments', 'Payment collection in the product', 1499),
  row('Custom AI Products', 'Hosting Setup', 'Hosting for the AI product', 1499),
  row('Custom AI Products', 'Extra AI Feature', 'One additional AI feature', 1999),
  row('Custom AI Products', 'Admin Panel', 'Admin panel for the product', 4999),

  // 08 Smart AI Integrations
  row('Smart AI Integrations', 'Extra Workflow', 'One additional automated workflow', 999),
  row('Smart AI Integrations', 'Extra Integration', 'One additional tool integration', 999),
  row('Smart AI Integrations', 'AI Search', 'AI search on existing content', 1499),
  row('Smart AI Integrations', 'Image Generation', 'AI image generation in the product', 1499),

  // 09 Instant Tech Support
  row('Instant Tech Support', 'Extra 30 Min', 'Another 30-minute support block', 399, 'session'),
  row('Instant Tech Support', 'Night / Priority', 'Priority or out-of-hours support', 299, 'session'),

  // 10 Hourly Tech Talent
  row('Hourly Tech Talent', 'Extra Hour', 'One additional billed hour', 499, 'hour'),
  row('Hourly Tech Talent', 'Extra Bug Fix', 'One additional bug fix while on the clock', 299),
  row('Hourly Tech Talent', 'Speed Optimization', 'Performance and loading improvements', 999),
  row('Hourly Tech Talent', 'Code Review', 'Review of the agreed code area', 999),
  row('Hourly Tech Talent', 'API Integration', 'One API integration', 1499),
  row('Hourly Tech Talent', 'New Feature', 'One small new feature', 1999),
  row('Hourly Tech Talent', 'Priority / Out-of-hours', 'Same-day or after-hours availability', 299, 'request'),

  // 11 Managed Tech Operations
  row('Managed Tech Operations', 'Extra website/app', 'One additional website or app under management', 1999, 'month'),
  row('Managed Tech Operations', 'Extra server', 'One additional managed server', 999, 'month'),
  row('Managed Tech Operations', 'Extra team user', 'One additional team user on the managed workspace', 199, 'month'),
  row('Managed Tech Operations', '24×7 support', 'Round-the-clock support cover', 2999, 'month'),
  row('Managed Tech Operations', 'Dedicated tech manager', 'A named tech manager for the account', 4999, 'month'),
  row('Managed Tech Operations', 'New feature development', 'One new feature built for the managed product', 1999),
  row('Managed Tech Operations', 'Security audit', 'Security review with a written report', 2999),
  row('Managed Tech Operations', 'Cloud cost optimization', 'Review and reduce the monthly cloud bill', 2999),

  // 13 CTO & Tech Co-founder
  row('CTO & Tech Co-founder', 'Extra Call', 'One additional consultation call', 499, 'session'),
  row('CTO & Tech Co-founder', 'Tech Roadmap', 'Technical execution roadmap', 2999),
  row('CTO & Tech Co-founder', 'Investor Tech Review', 'Technical review for an investor round', 2999),
  row('CTO & Tech Co-founder', 'Fractional CTO', 'Ongoing fractional CTO support', 9999, 'month'),

  // 14 SEO & Analytics
  row('SEO & Analytics', 'Extra Keyword', 'One additional target keyword', 199),
  row('SEO & Analytics', 'Blog Post', 'One optimized blog post', 499, 'post'),
  row('SEO & Analytics', 'Google Business Profile', 'Profile setup and optimization', 999),
  row('SEO & Analytics', 'Backlinks', 'Backlink outreach for the site', 1999),

  // 15 Social Media Account Management
  row('Social Media Account Management', 'Extra Post', 'One additional post', 99, 'post'),
  row('Social Media Account Management', 'Extra Reel', 'One additional reel', 499, 'reel'),
  row('Social Media Account Management', 'Extra Platform', 'Add one more platform', 999, 'month'),

  // 16 Instagram & Facebook Marketing
  row('Instagram & Facebook Marketing', 'Reel', 'One edited reel', 499, 'reel'),
  row('Instagram & Facebook Marketing', 'Story Pack', 'A set of branded stories', 299, 'pack'),
  row('Instagram & Facebook Marketing', 'Ad Creative', 'One ad creative with copy', 399),

  // 17 Google & Meta Ads Management
  row('Google & Meta Ads Management', 'Conversion Tracking Setup', 'Pixels and conversion events', 999),
  row('Google & Meta Ads Management', 'Extra Campaign', 'One additional ad campaign', 1499),

  // 18 LinkedIn Marketing
  row('LinkedIn Marketing', 'Extra Post', 'One additional LinkedIn post', 299, 'post'),
  row('LinkedIn Marketing', 'Banner', 'LinkedIn banner design', 299),
  row('LinkedIn Marketing', 'Article', 'One long-form LinkedIn article', 499),

  // 19 Video Editing
  row('Video Editing', 'Basic Edit (60 sec)', 'Edit up to 60 seconds', 499),
  row('Video Editing', 'Pro Edit (90 sec)', 'Edit up to 90 seconds', 999),
  row('Video Editing', 'Premium Edit (10 min)', 'Edit up to 10 minutes', 1499),
  row('Video Editing', 'Thumbnail', 'One thumbnail design', 199),
  row('Video Editing', 'Extra Reel', 'One additional reel edit', 299, 'reel'),

  // 20 Graphic Design
  row('Graphic Design', 'Extra Post', 'One additional social media post', 199, 'post'),
  row('Graphic Design', 'Business Card', 'Business card design', 299),
  row('Graphic Design', 'Poster / Flyer', 'Poster or flyer design', 399),
  row('Graphic Design', 'Banner', 'Banner design', 399),
  row('Graphic Design', 'Logo', 'Logo design', 799),
  row('Graphic Design', 'Brochure', 'Brochure design', 999),
  row('Graphic Design', 'Packaging', 'Packaging design', 1999),
  row('Graphic Design', 'Brand Kit', 'Complete brand kit', 2999),
  row('Graphic Design', 'Source File', 'Editable source files', 199),

  // 21 QA Services
  row('QA Services', 'Extra Test Round', 'One additional test round', 999),
  row('QA Services', 'Automation Script', 'One automated test script', 2999),

  // 22 Data Analytics & Research
  row('Data Analytics & Research', 'Extra Dashboard', 'One additional dashboard', 2999),
  row('Data Analytics & Research', 'Extra Report', 'One additional research report', 1999),
]);

/**
 * Every catalog row from a previous pricing list. They are pruned from the
 * database (and hidden from providers) on the next catalog load.
 */
export const LEGACY_ADDON_CATALOG = Object.freeze([
  // Website
  row('Website Development', 'Extra Landing Page', 'One additional landing page', 2499),
  row('Website Development', 'Extra Website Page', 'Additional inner page', 999),
  row('Website Development', 'Website Content Update', 'Small text and image updates', 499, 'request'),
  row('Website Development', 'Contact Form Integration', 'Custom enquiry form', 999),
  row('Website Development', 'WhatsApp Integration', 'WhatsApp chat button and CTA', 799),
  row('Website Development', 'Payment Gateway Integration', 'Payment gateway setup', 2999),
  row('Website Development', 'Booking System', 'Appointment or booking functionality', 4999),
  row('Website Development', 'Blog Setup', 'Blog section with CMS integration', 2499),
  row('Website Development', 'Speed Optimization', 'Performance and loading improvements', 1999),
  row('Website Development', 'Website Maintenance', 'Routine updates and checks', 1499, 'month'),

  // App
  row('Mobile App Development', 'Extra App Screen', 'One additional app screen', 1499),
  row('Mobile App Development', 'Push Notifications', 'Notification setup', 2499),
  row('Mobile App Development', 'OTP Authentication', 'Mobile OTP login integration', 2999),
  row('Mobile App Development', 'Social Login', 'Google or other supported login', 1999),
  row('Mobile App Development', 'Payment Integration', 'Payment gateway integration', 3999),
  row('Mobile App Development', 'Analytics Integration', 'App usage tracking setup', 1999),
  row('Mobile App Development', 'Crash Monitoring', 'Crash reporting configuration', 1499),
  row('Mobile App Development', 'Deep Linking', 'Open specific app screens from links', 2499),
  row('Mobile App Development', 'App Store Assistance', 'Store listing and submission assistance', 2999),
  row('Mobile App Development', 'App Maintenance', 'Routine updates and monitoring', 2999, 'month'),

  // UI/UX Design
  row('UI/UX Design', 'Extra Screen Design', 'One additional screen', 999),
  row('UI/UX Design', 'Interactive Prototype', 'Clickable prototype', 2499),
  row('UI/UX Design', 'UX Audit', 'Usability review and recommendations', 2999),
  row('UI/UX Design', 'User Flow Mapping', 'User journeys and flow diagrams', 1499),
  row('UI/UX Design', 'Wireframe Pack', 'Wireframes for up to 5 screens', 2499),
  row('UI/UX Design', 'Mobile Responsive Design', 'Adapt existing design for mobile', 1999),
  row('UI/UX Design', 'Design Handoff', 'Developer-ready specifications', 1499),
  row('UI/UX Design', 'Competitor UI Analysis', 'Review of up to 3 competitors', 1999),
  row('UI/UX Design', 'Monthly Design Support', 'Small design changes and consultation', 4999, 'month'),

  // AI/ML
  row('AI/ML Development', 'AI Chatbot Integration', 'Add a chatbot to an existing product', 4999),
  row('AI/ML Development', 'AI API Integration', 'Integrate a supported AI API', 3999),
  row('AI/ML Development', 'Document Summarization', 'AI-based document summaries', 4999),
  row('AI/ML Development', 'AI Content Generation', 'Text generation workflow', 3999),
  row('AI/ML Development', 'RAG Knowledge Base', 'Search and answer from company documents', 9999),
  row('AI/ML Development', 'Semantic Search', 'Meaning-based search functionality', 5999),
  row('AI/ML Development', 'AI Image Generation', 'Integrate image generation capabilities', 4999),
  row('AI/ML Development', 'Workflow Automation', 'Automate a defined AI-assisted workflow', 4999),
  row('AI/ML Development', 'Model Evaluation Report', 'Evaluate model outputs against criteria', 3999),
  row('AI/ML Development', 'AI Maintenance & Monitoring', 'Usage, errors and performance checks', 4999, 'month'),

  // SEO & Analytics
  row('SEO & Analytics', 'SEO Audit', 'Full website SEO audit', 2999),
  row('SEO & Analytics', 'On-Page SEO', 'On-page optimization', 2999, 'month'),
  row('SEO & Analytics', 'Keyword Research', 'Keyword research service', 1999),
  row('SEO & Analytics', 'Full SEO Monthly', 'Ongoing SEO management', 7999, 'month'),
  row('SEO & Analytics', 'GA4 + GSC Setup', 'Analytics and Search Console setup', 1499),
  row('SEO & Analytics', 'Monthly Report', 'Monthly SEO and analytics report', 999, 'month'),

  // Social Media Management
  row('Social Media Management', 'Social Media Management', 'All social media platforms managed end to end', 9999, 'month'),
  row('Social Media Management', 'Barter Collab Influencer', 'Platform fees only for a barter collaboration', 0),
  row('Social Media Management', 'Instagram Management', 'Instagram content, posting and growth', 2999, 'month'),
  row('Social Media Management', 'LinkedIn Management', 'LinkedIn content, posting and outreach', 2999, 'month'),
  row('Social Media Management', 'Personal Brand Management', 'Founder positioning and content across channels', 9999, 'month'),
  row('Social Media Management', 'Facebook Management', 'Facebook page content and growth', 2999, 'month'),
  row('Social Media Management', 'Twitter / X Management', 'Twitter/X content, posting and engagement', 2999, 'month'),
  row('Social Media Management', 'Influencer Marketing', 'Influencer campaign planning and coordination', 2999),

  // Managed Tech Operations
  row(
    'Managed Tech Operations',
    'Entire Tech Operation Management',
    'App + Web + Backend full IT tech management for your business',
    9999,
    'month',
  ),

  // Instagram & Facebook Marketing
  row('Instagram & Facebook Marketing', 'Reels Pack', '5 short-form reels edited and captioned', 4999, 'pack'),
  row('Instagram & Facebook Marketing', 'Carousel Post Pack', '5 branded carousel posts', 3499, 'pack'),
  row('Instagram & Facebook Marketing', 'Facebook Page Setup', 'Page sections, tabs, and cover design', 1999),
  row('Instagram & Facebook Marketing', 'Meta Ads Management', 'Campaign setup and optimisation on Meta', 4999, 'month'),
  row('Instagram & Facebook Marketing', 'Monthly Content Calendar', '30-day cross-platform posting plan', 1999, 'month'),

  // Google & Meta Ads Management
  row('Google & Meta Ads Management', 'Ad Account Setup', 'Accounts, pixels, and conversion tracking', 2499),
  row('Google & Meta Ads Management', 'Google Search Campaign', 'One search campaign built and launched', 3999),
  row('Google & Meta Ads Management', 'Meta Ads Campaign', 'One Meta campaign built and launched', 3999),
  row('Google & Meta Ads Management', 'Ad Creative Pack', '10 ad creatives with copy variants', 2999, 'pack'),
  row('Google & Meta Ads Management', 'Landing Page Audit', 'Conversion review of the ad landing page', 1999),
  row('Google & Meta Ads Management', 'Monthly Optimisation', 'Ongoing campaign tuning and reporting', 5999, 'month'),

  // Video Editing & Graphic Designing
  row('Video Editing & Graphic Designing', 'Short-Form Reel Edit', 'One reel up to 60 seconds', 299),
  row('Video Editing & Graphic Designing', 'Logo Design', 'One logo concept with a final file set', 499),
  row('Video Editing & Graphic Designing', 'Thumbnail Pack', '5 YouTube thumbnails', 399, 'pack'),
  row('Video Editing & Graphic Designing', 'Social Creative Pack', '5 branded posts for social media', 599, 'pack'),
  row('Video Editing & Graphic Designing', 'Subtitles & Captions', 'Burned-in or SRT captions for one video', 199),
  row('Video Editing & Graphic Designing', 'Color Grading', 'Colour correction and grade for one video', 499),
  row('Video Editing & Graphic Designing', 'Motion Graphics Pack', 'Animated titles, lower thirds, and transitions', 999, 'pack'),
  row('Video Editing & Graphic Designing', 'Monthly Editing Retainer', 'Up to 4 short-form videos edited per month', 999, 'month'),

  // Cyber Security & IT Security
  row('Cyber Security & IT Security', 'Security Audit', 'Review of one application or website', 4999),
  row('Cyber Security & IT Security', 'Vulnerability Assessment', 'Scan and report for one environment', 3999),
  row('Cyber Security & IT Security', 'Penetration Test', 'Manual testing of one web application', 14999),
  row('Cyber Security & IT Security', 'Data Protection Setup', 'Encryption, access control, and backup rules', 7999),
  row('Cyber Security & IT Security', 'Firewall & Endpoint Setup', 'Configure perimeter and device protection', 5999),
  row('Cyber Security & IT Security', 'Incident Response Support', 'Triage and containment for one incident', 9999, 'incident'),
  row('Cyber Security & IT Security', 'Compliance Review', 'Gap review against ISO 27001 or SOC 2', 9999),
  row('Cyber Security & IT Security', 'Monthly Security Monitoring', 'Alert review and patching guidance', 4999, 'month'),

  // Cloud & DevOps Services
  row('Cloud & DevOps Services', 'AWS Setup', 'Account, networking, and core services setup', 9999, 'deployment'),
  row('Cloud & DevOps Services', 'Azure Setup', 'Subscription, networking, and core services setup', 9999, 'deployment'),
  row('Cloud & DevOps Services', 'CI/CD Pipeline Setup', 'Build and deploy pipeline for one repository', 4999),
  row('Cloud & DevOps Services', 'Docker & Kubernetes Setup', 'Containerise and orchestrate one service', 7999),
  row('Cloud & DevOps Services', 'Infrastructure as Code', 'Terraform or equivalent for one environment', 6999),
  row('Cloud & DevOps Services', 'Cloud Migration', 'Move one workload to the agreed provider', 14999, 'deployment'),
  row('Cloud & DevOps Services', 'Serverless Setup', 'Deploy one workflow on serverless services', 7999),
  row('Cloud & DevOps Services', 'Monitoring & Logging', 'Metrics, logs, and alerting for one environment', 3999),
  row('Cloud & DevOps Services', 'Cloud Cost Optimization', 'Review and reduce one monthly cloud bill', 2999),
  row('Cloud & DevOps Services', 'Monthly DevOps Retainer', 'Ongoing pipeline and infrastructure support', 9999, 'month'),

  // Emerging Technologies
  row('Emerging Technologies', 'Feasibility Consultation', 'Scope and feasibility for one emerging-tech idea', 3999, 'session'),
  row('Emerging Technologies', 'Smart Contract Development', 'One reviewed contract with tests', 14999),
  row('Emerging Technologies', 'Web3 dApp Build', 'One connected web3 application flow', 24999),
  row('Emerging Technologies', 'NFT Platform Setup', 'Minting and collection setup', 19999),
  row('Emerging Technologies', 'IoT Prototype', 'One connected device prototype', 14999),
  row('Emerging Technologies', 'AR/VR Experience', 'One interactive AR or VR experience', 14999),
  row('Emerging Technologies', 'Edge Computing Setup', 'Deploy one workload at the edge', 11999),
  row('Emerging Technologies', 'Technology Roadmap', 'Adoption plan for an emerging technology', 5999),

  // QA Services
  row('QA Services', 'Test Plan', 'Scope, approach, and coverage plan', 2999),
  row('QA Services', 'Manual Test Case Suite', 'Documented cases for one release', 3999),
  row('QA Services', 'Automation Suite', 'Automated regression suite for one product', 9999),
  row('QA Services', 'API Test Suite', 'Automated API checks for one service', 5999),
  row('QA Services', 'Performance Test', 'Load test with a findings report', 6999),
  row('QA Services', 'Mobile App Test Pass', 'Device matrix testing for one release', 4999),
  row('QA Services', 'Security Testing', 'Security checks for one application', 8999),
  row('QA Services', 'Accessibility Audit', 'WCAG review with a remediation list', 4999),
  row('QA Services', 'Monthly QA Retainer', 'Ongoing testing for each release', 9999, 'month'),

  // Data Analytics and Research
  row('Data Analytics and Research', 'Data Audit', 'Review data sources, quality, and gaps', 4999),
  row('Data Analytics and Research', 'Data Cleaning', 'Clean and structure one dataset', 2999),
  row('Data Analytics and Research', 'Dashboard Setup', 'One dashboard with the agreed metrics', 5999),
  row('Data Analytics and Research', 'Market Research Report', 'Research and report on one market', 7999),
  row('Data Analytics and Research', 'Competitor Research', 'Analysis of up to 5 competitors', 4999),
  row('Data Analytics and Research', 'Survey Design & Analysis', 'Survey design, fielding, and analysis', 3999),
  row('Data Analytics and Research', 'Monthly Insights Report', 'Monthly analysis and recommendations', 4999, 'month'),
  row('Data Analytics and Research', 'Data Strategy Session', 'Define metrics and a data roadmap', 2999, 'session'),

  // CTO & Tech Co-founder
  row('CTO & Tech Co-founder', 'Tech Talent Monthly', '2 hours of technical talent support', 4999, 'month'),
  row('CTO & Tech Co-founder', 'Technical Architecture Review', 'Review the proposed system architecture', 4999, 'session'),
  row('CTO & Tech Co-founder', 'Codebase Review', 'Review code quality and maintainability', 3999, 'session'),
  row('CTO & Tech Co-founder', 'Technology Stack Consultation', 'Recommend technologies for the product', 2999, 'session'),
  row('CTO & Tech Co-founder', 'Technical Roadmap', 'Prepare a technical execution roadmap', 4999),
  row('CTO & Tech Co-founder', 'Sprint Planning Support', 'Plan development priorities and sprints', 2999, 'session'),
  row('CTO & Tech Co-founder', 'Developer Interview Support', 'Technical candidate evaluation', 1999, 'candidate'),
  row('CTO & Tech Co-founder', 'Engineering Team Assessment', 'Review team processes and delivery', 4999),
  row('CTO & Tech Co-founder', 'Cloud Architecture Consultation', 'Review cloud architecture and scalability', 4999, 'session'),
  row('CTO & Tech Co-founder', 'CTO Advisory Session', 'Strategic technical decision-making support', 5999, 'session'),
]);

/**
 * Catalog rows that were replaced by a newer per-category list. They are pruned
 * from the database on the next catalog load so providers stop seeing them.
 */
export const RETIRED_ADDON_CATALOG = Object.freeze([
  ...LEGACY_ADDON_CATALOG,
  // Entire IT Management was renamed to Data Analytics and Research.
  row('Entire IT Management', 'IT Infrastructure Audit', '', 0),
  row('Entire IT Management', 'IT Asset Inventory', '', 0),
  row('Entire IT Management', 'Employee Onboarding Setup', '', 0),
  row('Entire IT Management', 'Employee Offboarding', '', 0),
  row('Entire IT Management', 'Access Control Review', '', 0),
  row('Entire IT Management', 'Software License Audit', '', 0),
  row('Entire IT Management', 'IT Policy Documentation', '', 0),
  row('Entire IT Management', 'Vendor Coordination', '', 0),
  row('Entire IT Management', 'Disaster Recovery Plan', '', 0),
  row('Entire IT Management', 'Monthly IT Management Report', '', 0),
  row('SEO & Analytics', 'Extra 5 Keywords', '', 0),
  row('SEO & Analytics', 'Extra Blog', '', 0),
  row('SEO & Analytics', 'Local SEO', '', 0),
  row('SEO & Analytics', 'Link Building', '', 0),
  row('Social Media Management', 'Extra Social Post', '', 0),
  row('Social Media Management', 'Carousel Design', '', 0),
  row('Social Media Management', 'Reel Editing', '', 0),
  row('Social Media Management', 'Story Design Pack', '', 0),
  row('Social Media Management', 'Content Calendar', '', 0),
  row('Social Media Management', 'Hashtag Research', '', 0),
  row('Social Media Management', 'Profile Optimization', '', 0),
  row('Social Media Management', 'Community Management', '', 0),
  row('Social Media Management', 'Paid Ads Management', '', 0),
  row('Social Media Management', 'Monthly Performance Report', '', 0),
  row('Managed Tech Operations', 'Server Health Check', '', 0),
  row('Managed Tech Operations', 'Backup Configuration', '', 0),
  row('Managed Tech Operations', 'Backup Restoration Test', '', 0),
  row('Managed Tech Operations', 'Uptime Monitoring', '', 0),
  row('Managed Tech Operations', 'SSL Configuration', '', 0),
  row('Managed Tech Operations', 'Deployment Assistance', '', 0),
  row('Managed Tech Operations', 'Log Monitoring', '', 0),
  row('Managed Tech Operations', 'Incident Response Support', '', 0),
  row('Managed Tech Operations', 'Cloud Cost Review', '', 0),
  row('Managed Tech Operations', 'Operations Support Plan', '', 0),
  // Tech Enhancement was merged into Hourly Tech Talent.
  row('Tech Enhancement', 'Extra Bug', '', 0),
  row('Tech Enhancement', 'Speed Optimization', '', 0),
  row('Tech Enhancement', 'Code Review', '', 0),
  row('Tech Enhancement', 'API Integration', '', 0),
  row('Tech Enhancement', 'New Feature', '', 0),
  // IT Solution was retired; Managed Tech Operations covers office IT.
  row('IT Solution', 'Extra User', '', 0),
  row('IT Solution', 'On-site Visit', '', 0),
  row('IT Solution', 'Data Migration', '', 0),
  row('IT Solution', 'CRM/ERP Setup', '', 0),
  // Earlier Managed Tech Operations add-ons, replaced by the final list.
  row('Managed Tech Operations', 'Extra Server', '', 0),
  row('Managed Tech Operations', '24/7 Support', '', 0),
  row('Managed Tech Operations', 'Uptime Monitoring', '', 0),
  row('Managed Tech Operations', 'Patching & Backups', '', 0),
  row('Managed Tech Operations', 'Backup Restoration Test', '', 0),
  row('Managed Tech Operations', 'Office IT & Workspace', '', 0),
  row('Managed Tech Operations', 'Network & WiFi Support', '', 0),
  row('Managed Tech Operations', 'CRM / ERP Support', '', 0),
  // Payment Test category retired — its add-ons are pruned from the database.
  row('Payment Test', 'Test Add-on', '', 0),
  row('Payment Test', 'Extra Verification Pass', '', 0),
  row('Payment Test', 'Priority Test Support', '', 0),
]);
