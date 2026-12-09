FROM nginx:1.30-alpine
COPY --from=conf default.conf /etc/nginx/conf.d/default.conf
COPY . /usr/share/nginx/html
EXPOSE 80
