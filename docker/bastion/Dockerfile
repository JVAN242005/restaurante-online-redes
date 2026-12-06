FROM ubuntu:22.04

RUN apt update && \
    apt install -y \
    openssh-server \
    iproute2 \
    curl \
    tcpdump

RUN mkdir /var/run/sshd

RUN mkdir -p /root/.ssh

COPY authorized_keys /root/.ssh/authorized_keys

RUN chmod 700 /root/.ssh && \
    chmod 600 /root/.ssh/authorized_keys

EXPOSE 22

CMD ["/usr/sbin/sshd","-D"]