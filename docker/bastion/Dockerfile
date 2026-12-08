FROM ubuntu:22.04

RUN apt update && \
    apt install -y \
    openssh-server \
    iproute2 \
    curl \
    tcpdump && \
    rm -rf /var/lib/apt/lists/*

RUN mkdir /var/run/sshd

RUN mkdir -p /root/.ssh

COPY authorized_keys /root/.ssh/authorized_keys
COPY sshd_config /etc/ssh/sshd_config

RUN chmod 700 /root/.ssh && \
    chmod 600 /root/.ssh/authorized_keys && \
    chmod 600 /etc/ssh/sshd_config

EXPOSE 22

CMD ["/usr/sbin/sshd", "-D", "-e", "-f", "/etc/ssh/sshd_config"]