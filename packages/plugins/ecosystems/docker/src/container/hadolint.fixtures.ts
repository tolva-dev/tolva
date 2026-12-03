/** hadolint 2.15.1 -f json over recordedDockerfiles, with checkout paths made relative as the tool runner does. */
export const hadolintOutput =
  '[{"code":"DL3006","column":1,"file":"Dockerfile","level":"warning","line":1,"message":"Always tag the version of an image explicitly"},{"code":"DL3009","column":1,"file":"Dockerfile","level":"info","line":2,"message":"Delete the apt lists (/var/lib/apt/lists) after installing something"},{"code":"DL3008","column":1,"file":"Dockerfile","level":"warning","line":2,"message":"Pin versions in apt get install. Instead of `apt-get install <package>` use `apt-get install <package>=<version>`"},{"code":"DL3015","column":1,"file":"Dockerfile","level":"info","line":2,"message":"Avoid additional packages by specifying `--no-install-recommends`"},{"code":"DL3003","column":1,"file":"Dockerfile","level":"warning","line":3,"message":"Use WORKDIR to switch to a directory"},{"code":"DL4006","column":1,"file":"Dockerfile","level":"warning","line":5,"message":"Set the SHELL option -o pipefail before RUN with a pipe in it. If you are using /bin/sh in an alpine image or if your shell is symlinked to busybox then consider explicitly setting your SHELL to /bin/ash, or disable this check"},{"code":"DL3002","column":1,"file":"Dockerfile","level":"warning","line":6,"message":"Last USER should not be root"},{"code":"DL3066","column":1,"file":"Dockerfile","level":"info","line":6,"message":"Non-numeric user-id may not be resolvable by host system"},{"code":"DL3025","column":1,"file":"Dockerfile","level":"warning","line":7,"message":"Use arguments JSON notation for CMD and ENTRYPOINT arguments"}]';

/** The Dockerfiles hadolintOutput was recorded over. */
export const recordedDockerfiles = {
  Dockerfile: `FROM ubuntu
RUN apt-get update && apt-get install -y curl
RUN cd /app && make
ADD app.tar.gz /app
RUN curl -sSL https://example.org/install.sh | sh
USER root
CMD node server.js
`,
  'docker/Dockerfile.worker': `FROM node:22.11.0-alpine
WORKDIR /app
RUN npm install
COPY . .
`,
};
