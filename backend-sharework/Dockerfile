FROM node:20-alpine

WORKDIR /usr/src/app

COPY package.json package-lock.json ./
RUN npm install --omit=dev && chown -R node:node /usr/src/app

COPY --chown=node:node src ./src

ENV NODE_ENV=production
EXPOSE 5000

USER node
CMD ["node", "src/server.js"]
