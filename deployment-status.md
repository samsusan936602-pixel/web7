# cobrfortex.com 部署状态

更新时间：2026-07-20

## 已完成

- 网站已部署到服务器 `54.193.32.85`
- `cobrfortex.com` 与 `www.cobrfortex.com` 的 Cloudflare `A` 记录已指向服务器
- Nginx 反向代理已配置完成
- Next.js 服务已注册为 `systemd` 服务并开机自启
- HTTPS 证书已签发并启用
- Cloudflare Email Routing 已启用
- `support@cobrfortex.com` 已配置为转发到 `chrhbcgdhdhx@gmail.com`
- Cloudflare 收件所需 `MX` 与 `SPF` 记录已存在
- 项目源码已修复构建问题：
  - 移除了会导致构建不稳定的 Google 字体依赖
  - 修正了站点元数据基础域名为 `https://cobrfortex.com`

## 当前服务信息

- 站点地址：`https://cobrfortex.com`
- 备用地址：`https://www.cobrfortex.com`
- 应用目录：`/opt/cobrfortex-app`
- 服务名：`cobrfortex.service`

## 待你手动完成

- 在 Gmail 中把 Brevo SMTP 配到“以其他地址发送”
- 在 Brevo 后台完成发件域名验证与发件人创建

## Brevo 当前阻塞

- 已验证你提供的 Brevo API key 可用
- 但该账号的 sender/domain 管理 API 返回：
  - `This endpoint is currently not available for your account`
- 因此无法通过 API 自动创建：
  - 发件域名
  - DKIM / SPF / DMARC 所需记录
  - `support@cobrfortex.com` 发件人

## 建议下一步

1. 登录 Brevo 后台
2. 进入 senders / domains
3. 添加域名 `cobrfortex.com`
4. 把 Brevo 提供的 DNS 记录发给我，或让我继续帮你补到 Cloudflare
5. 在 Gmail 中完成 Brevo SMTP 验证码确认
