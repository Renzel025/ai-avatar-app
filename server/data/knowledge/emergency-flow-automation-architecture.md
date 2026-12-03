# P1/P0 automation bot architecture

> *"These documentation explain how I deployed this project from scratch, including the tools, technologies, and services I used to build this automation\.*
> 
> *Additionally, this automation is based on our current SOP process, which has been automated to help our team respond more quickly whenever a critical or major issue occurs\.*
> 
> *Since these types of incidents require immediate identification and resolution, automating the process helps reduce response time and ensures the appropriate teams are notified as quickly as possible\."*
> 
> 
> 

## **Project Requirements**

These documents explain how I deployed this project from scratch, including the tools, technologies, and services required to build this automation\.

### **Cloud Provider**

- **Alibaba Cloud** – Hosts the server where the automation runs\.

- **systemd** – Keeps the Python application running 24/7 as a service\.

- **NGINX** – Acts as a reverse proxy and provides HTTPS/SSL for secure communication\.

    - Regarding the cloud provider, if you just want to try the project first or perform some testing, you can run everything locally\. I recommend using Python with a virtual environment \(`venv`\) and using **ngrok** to host your API like \(FastAPI\) for testing\.

    ```Bash
    # 1. Create and activate a Python virtual environment, then install the required dependencies.
    python3 -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    
    # 2. (First-time setup only) Create the environment files from the templates,
    # then update them with your actual development values.
    # If you already have .env and .env.dev files, skip this step to avoid overwriting them.
    
    cp env.example .env
    cp env.dev.example .env.dev
    
    # Open the .env and .env.dev files and replace the placeholder values
    # with your actual development secrets and configuration.
    
    # 3. Start the application in the foreground.
    ENV_PROFILE=dev bash scripts/run_dev.sh
    
    # 4. In a separate terminal, start an ngrok tunnel.
    ngrok http 8000
    
    # ngrok will generate a public URL, for example:
    https://ab12cd.ngrok-free.app
    
    # 5. Configure the ngrok URL as the webhook endpoint
    in the Lark Developer Console.
    Event Subscription → Request URL:
    https://ab12cd.ngrok-free.app/lark/webhook
    ```

### **Code for automation**

- **Python** – The primary language used to build this automation\. However, the choice of programming language depends on your preference and use case\. Some developers may prefer **Node\.js**, as it is more familiar to them\.

- **Python Packages** – Install the required dependencies listed in `requirements.txt`\.

### **Lark Bot Development**

- **Lark Developer Console** – Used to create and configure the bot\.

    - Configure the required permissions and scopes\.

    - Set up URL request lark webhook

    - Choose between using the official Lark SDK or implementing your own HTTP requests\.

        - And take note if you choose SDK, you don't need to setup anymore like nginx , domains and etc related to HTTP requests

    - Refer to the Lark documentation for the specific APIs and implementation that best fit your automation requirements\.

### **AI**

- **Claude** – The LLM used to help with code implementation, problem\-solving, and agentic workflows during development\.

### **Version Control**

- **GitHub** – Used to store the project's source code, manage version control, and push changes to the repository before pulling them to the server for deployment\.

- **Jenkins \(Optional\)** – Used to automate deployments from the development environment to production\. I use Jenkins because my bot has two separate environments: **Development \(Dev\)** and **Production \(Prod\)**\.



This diagram illustrates the complete workflow of every request sent to the Lark \(Feishu\) APIs\.

![image\.png](Images_attachments/image%2010.png)

You can view the complete architecture and learn how it works \- https://larkopsai\-architecture\.netlify\.app/



## **Deployment**

### **Setup python and claude code**


We start by taking an agentic method, where we use **Claude** as our AI coding assistant to help us design and implement the code\.

Once the implementation is complete, the code is deployed to the server, where it runs automation\.


I use **Visual Studio Code** as my IDE, although you can also use **PyCharm** or any IDE you prefer\.


Once you have installed Visual Studio Code, open the integrated terminal to begin the setup process\.

![888a9eb0\-d479\-41a6\-817b\-4bf85af84979\.jpeg](Images_attachments/888a9eb0-d479-41a6-817b-4bf85af84979.jpeg)


Install Claude Code in your VS code terminal 
https://code\.claude\.com/docs/en/overview

![img\_v3\_02141\_dd5125b6\-a65e\-42ce\-a9aa\-dda2f1e456hu\.jpg](Images_attachments/img_v3_02141_dd5125b6-a65e-42ce-a9aa-dda2f1e456hu.jpg)


Put these to your terminal

```Bash
# 1. Install Claude Code. # Note: Check which shell you are using first, as the installation steps may vary depending on your shell.
curl -fsSL https://claude.ai/install.sh | bash

# 3. Once done installing start Claude Code to check if it is already working
claude
```

![image\.png](Images_attachments/image%2014.png)

go to extension \> search for Claude Code then install

![c024cd44\-69ee\-4198\-9e73\-c08720c372d9\.jpeg](Images_attachments/c024cd44-69ee-4198-9e73-c08720c372d9.jpeg)

Once done installing Claude extension on VS code, you can use the code Claude beside 

![55a2569b\-a5f2\-444a\-8e87\-435380c3060e\.jpeg](Images_attachments/55a2569b-a5f2-444a-8e87-435380c3060e.jpeg)

I recommend two ways of using **Claude Code**\. You can either use the **Claude Code extension** directly within your IDE, where it appears alongside your code, or use **Claude Code** from the terminal\.


If you choose to use the terminal, make sure you are inside your project's root directory before running the `claude` command\. This allows Claude Code to recognize the correct project, understand its structure, and configure it accordingly\.


![image\.png](Images_attachments/image%2011.png)

### **Setup Github**

Once your project is ready, push it to your GitHub repository for version control and backup\.


By the way, these are the repositories for my project\. I maintain two separate repositories\.
Prod \- https://github\.com/Renzel025/lark\-ops\-ai
Dev \- https://github\.com/Renzel025/lark\-ops\-ai\-dev

But for now, just focus on your own repo \. No need to make two repos like this

Create your own repository on **GitHub**\. You can also use **GitLab** or any other Git\-based platform, as long as you can push your code to a remote repository for version control and to keep track of your changes\.

![image\.png](Images_attachments/image%209.png)

### **Set Up Git and Push Your Project**

At your local terminal, run the following commands\. Before proceeding, make sure **Git** is installed on your local machine\.

#### **Install Git**

If Git is not installed, run:

```Bash
xcode-select --install    # Install Git
git --version             # Verify that Git is installed
```

#### **Configure Git**

Set your Git username and email address:

```Bash
git config --global user.name "your-github-username"
git config --global user.email "your-email@example.com"
```

#### **Configure ****`.gitignore`**

Before pushing your project to GitHub, create a `.gitignore` file to exclude files and directories that should not be committed\. The most important entries are `.env` and `.venv` 

Why do we need to git ignore it 

\.env \- Contains secrets and sensitive credentials\. Committing this file can result in a security breach\.
\.venv \- Contains the local Python virtual environment\. It isn't a security risk, but it should be excluded to keep the repository clean and avoid unnecessary files\.

The `.gitignore` file below is an example of the configuration I use in my project\.

```Bash
cd /path/to/your-project

cat > .gitignore <<'EOF'
.env
.env.*
!.env.example
__pycache__/
*.pyc
.venv/
venv/
.DS_Store
*.xlsx
*.log
EOF
```

#### **Initialize the Repository and Push to GitHub**

Once the `.gitignore` file is configured, initialize the Git repository and push your project to the remote repository you created on GitHub\.

```Bash
cd /path/to/your-project

git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/USER/NEW-REPO.git
git push -u origin main
```

> **Note:** Replace `https://github.com/USER/NEW-REPO.git` with the URL of your own GitHub repository\.
> 
> 

## **Create ECS \(ALIBABA CLOUD\) **

Proceed to create your ECS \(your server\) on Alibaba cloud 

![image\.png](Images_attachments/image%2018.png)

The UI is quite long, so you can simply scroll down\. One important thing to note is that you must create a **key pair** for your server\. This provides secure SSH access, meaning only users who have the corresponding private key will be able to connect to the server via SSH\.

![a702872d\-945c\-452d\-bb8d\-18f340b80a3d\.jpeg](Images_attachments/a702872d-945c-452d-bb8d-18f340b80a3d.jpeg)

- **Choose the Singapore region** — that's where the Lark cloud tenant lives \(`open-sg.larksuite.com`\)\. It lowers the latency of **every Lark event and API call**\.


##### **Create EIP** 

To assign a fixed public IP address to your ECS server, click **Fixed Public IP Address** and configure the required settings, such as selecting **Pay As You Go**, just as you did when creating the server\.

Once the fixed public IP has been created, associate it with your ECS instance, so it remains the same even if the server is restarted or stopped\.

![c001530c\-66a0\-40bc\-81f9\-0b45a8840f39\.jpeg](Images_attachments/c001530c-66a0-40bc-81f9-0b45a8840f39.jpeg)

This is just an sample when EIP is created

![image\.png](Images_attachments/image%202.png)

Click **Associate with Resource**, then select **ECS**, and choose the created instance to which you want to apply this EIP

![image\.png](Images_attachments/image%203.png)

Why do we need a fixed public IP address?

A fixed public IP address prevents issues with your domain configuration\. If your ECS instance uses a dynamic public IP, the IP address may change whenever the instance is stopped and started again\. When that happens, the DNS record for your domain will point to the old IP address, and your application will no longer be reachable until you update the DNS record\.

By using a fixed public IP address \(EIP\), your domain will always point to the same IP, eliminating the need to reconfigure your DNS records whenever the ECS instance is restarted\.



##### **Pull Project Repo**

Once done setting up your ECS server you can try to access by using ssh

```Bash
ssh -i ~/path/to/your-key.pem root@<server-ip>
```

###### **Setup git inside the ECS server**

```Bash
# Install Git (if not installed)
sudo yum install git -y      # or apt install git -y
git --version

# Set your Git identity
git config --global user.name "your-github-username"
git config --global user.email "your-email@example.com"

# Clone the repo
git clone https://github.com/USER/NEW-REPO.git
cd NEW-REPO
```

can try to use tree command on your repo to check all the contents

![image\.png](Images_attachments/image%207.png)

Since we've already cloned our project repository onto the ECS server, the next step is to install Python 3\.8, the required packages and dependencies, configure the `.env` file, and set up the systemd service\.

###### **Install python 3\.8 inside the server**

```Bash
# build tools + dep
sudo yum groupinstall -y "Development Tools" 
sudo yum install -y gcc openssl-devel bzip2-devel libffi-devel zlib-devel wget

# download + build python 3.8
cd /usr/src
sudo wget https://www.python.org/ftp/python/3.8.18/Python-3.8.18.tgz
sudo tar xzf Python-3.8.18.tgz

cd Python-3.8.18
sudo ./configure --enable-optimizations
sudo make altinstall
```

###### **Install the required packages and dependencies**

![image\.png](Images_attachments/image%201.png)



```Bash
cd /root/lark-ops-ai
/usr/local/bin/python3.8 -m pip install --upgrade pip
/usr/local/bin/python3.8 -m pip install -r p0_logic/requirements.txt
/usr/local/bin/python3.8 -c "import Crypto, fastapi, uvicorn, lark_oapi; print('all good')"
systemctl restart lark-ops-ai
```

###### **Config \(\.env\) **

There is a file generated by Claude that is named `env.example`\. Create a copy of it and name it `.env`, which will be used for our project\.

The `.env` file is where you store your important credentials, such as your Lark custom app's **App ID**, **App Secret**, and other sensitive configuration values\.


Type this command

```Bash
cp env.example .env
vi .env                     # store your secrets: app id/secret, encrypt key, and etc
```

Example like this 

![e5ded65e\-1e62\-4182\-864f\-1e252b57a0ab\.jpeg](Images_attachments/e5ded65e-1e62-4182-864f-1e252b57a0ab.jpeg)

once you're done entering the required details, you can save your changes and exit the Vim editor by typing `:wq!`\.



###### **Test Uvicorn **

Uvicorn is the ASGI web server that runs and serves your API\. It is responsible for starting your application and handling incoming HTTP requests\.

Since we've already installed all the required packages, including Uvicorn, we should test it first to make sure the application starts successfully before configuring it to run as a systemd service\.


```Bash
/usr/local/bin/python3.8 -m uvicorn main:app --host 127.0.0.1 --port 8000

#find the indication "Application startup complete" 
#then ctrl + c to exit
```



###### **Systemd service**

Once Uvicorn is running successfully, we can proceed to create a **systemd** service\. This allows our application to run 24/7 in the background, automatically start when the server boots, and restart automatically if it crashes

```Bash
sudo vi /etc/systemd/system/lark-ops-ai.service
```

Put this inside your service

```Bash
**# /etc/systemd/system/lark-ops-ai.service**
[Unit]
Description=Lark Ops AI (FastAPI + uvicorn)
After=network-online.target
Wants=network-online.target

[Service]
User=root
Group=root
WorkingDirectory=/root/lark-ops-ai
EnvironmentFile=/root/lark-ops-ai/.env
Environment=PYTHONUNBUFFERED=1
StandardOutput=journal
StandardError=journal

ExecStart=/usr/local/bin/python3.8 -m uvicorn main:app --host 127.0.0.1 --port 8000 --log-level info --access-log --wor>

Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Exit to vim editor :wq\!

```Bash
sudo systemctl daemon-reload
sudo systemctl enable lark-ops-ai
sudo systemctl start lark-ops-ai
```

###### 
**Lark OAPI **


This is only for checking , just to make sure this was already setup, because it is for our api to send data / events calls in lark or lark requests

![image\.png](Images_attachments/image%2013.png)







##### **Configuration Lark Request URL Webhook / Security layer**


###### **Domain configuration**

Configure the domain for our lark webhook

Locate your domain \> 1\. click Advanced DNS \> 2\. click ADD NEW RECORD

![2d76968e\-3c56\-47fe\-aaef\-819847e1d8b1\.jpeg](Images_attachments/2d76968e-3c56-47fe-aaef-819847e1d8b1.jpeg)

When adding a record you can just simply put this

![image\.png](Images_attachments/image%204.png)

![image\.png](Images_attachments/image%2021.png)

**Type** \- A Record

**Host** \- @

**Value** \- \<your\-ECSpublicipaddress\> \#ECSserver
**TTL** \- Automatic

So your domain now is http://mybot\.ink
But in putting that in request url as our lark webhook \- https://mybot\.ink/lark/webhook

Go back to server and we will proceed to configure this part , SSH, to your server

```Bash
ssh -i ~/path/to/your-key.pem root@<server-ip>
```

###### **SSL and Nginx configuration**

We configure the domain with SSL because Lark only accepts **HTTPS \(port 443\)**, not HTTP \(port 80\)\. So we install an SSL certificate and later we set up Nginx as a reverse proxy\.


Run these commands

```Bash
# DNS must already point to THIS server's public IP:
#   mybot.ink       A   <your-server-ip>
#   www.mybot.ink   A   <your-server-ip>
# verify (both must return the same IP):
curl -s ifconfig.me                 # your server's public IP
dig +short mybot.ink                # must return that same IP

# open port 80 (Let's Encrypt validates over HTTP):
sudo firewall-cmd --add-service=http --add-service=https --permanent && sudo firewall-cmd --reload

# install nginx + certbot:
sudo yum install -y nginx epel-release
sudo yum install -y certbot python3-certbot-nginx
sudo mkdir -p /var/www/certbot
```

Create the config with **only the port\-80 block** so certbot's challenge can be served \(the cert doesn't exist yet, so no 443 block yet\)\.

```Bash
sudo yum install -y nginx

sudo vi /etc/nginx/conf.d/mybot.ink.conf
```

Put only this for now

```Bash
server {
    listen 80;
    server_name mybot.ink www.mybot.ink;
    location ^~ /.well-known/acme-challenge/ {
        default_type "text/plain";
        root /var/www/certbot;
        allow all;
    }
    location / { return 301 https://$host$request_uri; }
}

```

```Bash
sudo nginx -t && sudo systemctl reload nginx
```

Now that Nginx is serving the challenge path, run certbot:

```JSON
sudo certbot certonly --webroot \
  -w /var/www/certbot \
  -d mybot.ink -d www.mybot.ink \
  --email you@example.com --agree-tos --no-eff-email
```

On success it writes:

```Plain Text
/etc/letsencrypt/live/mybot.ink/fullchain.pem
/etc/letsencrypt/live/mybot.ink/privkey.pem
```

In nginx config add the 443 block \(now the cert exists\)

Edit the same file and **add the HTTPS server block** below the port\-80 block:

```Bash
server {
    listen 443 ssl http2;
    server_name mybot.ink www.mybot.ink;

    ssl_certificate     /etc/letsencrypt/live/mybot.ink/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/mybot.ink/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    location /lark/webhook {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        client_max_body_size 20m;
    }

    location = /lark/oauth/callback {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / { return 404; }
}

```

Save \(:wq\!\), then:

```Bash
sudo nginx -t && sudo systemctl reload nginx    # must say "syntax is ok / test is successful"
```

Enable auto\-renew

```Bash
sudo systemctl enable --now certbot-renew.timer   # runs "certbot renew" ~2x/day
sudo certbot renew --dry-run                       # simulate — must say "success"
```

> ⚠️ **Note:** This guide uses **HTTP\-01 \(webroot\)** validation, which needs **port 80 open to the internet**\. If your security group blocks port 80 \(can't use `0.0.0.0/0`\), this will fail — use **DNS\-01** instead \(separate guide\)\.
> 
> 
> 

I'll add some info in the nginx configuration that can manually renew a cert and have auto renewal without opening a port 80 `0.0.0.0/0` on inbound rules of our security group in aliyun


But now we have a domain that already has SSL\. It can serve as HTTPS, so we can now put it on our Lark webhook\.


Later, we'll configure an additional security layer for inbound events coming from Lark\. We'll obtain Lark's outbound IP addresses and whitelist them so that only requests originating from Lark are allowed\.


We'll do this after we finish setting up the Lark app \(bot\), configuring the Lark webhook, and granting the bot the required permissions and scopes, because we need outbound permissions and scopes for this step\.

## **Create Lark App \(BOT\)**

Open lark developer console 
https://open\.larksuite\.com/app

Click create custom app

![image\.png](Images_attachments/image%2012.png)

Once done created add the feature bot

![e9913369\-e6a5\-4e15\-b73a\-320a66598c1b\.jpeg](Images_attachments/e9913369-e6a5-4e15-b73a-320a66598c1b.jpeg)

### **Configure Events \& Callback **


In my setup, I choose Developer's server because it's more applicable to my automation in inviting users to the P1/P0 meeting

Setup both Event configuration and Callback configuration

#### **Event Configuration **



##### **Subscription mode**

My setup uses "Send notifications to developer's server" 

![image\.png](Images_attachments/image%2015.png)

You can choose between these two 

![c71413c4\-95ca\-45d8\-8907\-76437875fbdf\.jpeg](Images_attachments/c71413c4-95ca-45d8-8907-76437875fbdf.jpeg)

I suggest using a **persistent connection** because, in subscription mode, the SDK handles the WebSocket connection, authentication, and decryption for you\. There's no need for a public domain, intranet penetration tools, signature verification, or custom decryption logic\. In short, you won't need to spend as much time setting everything up compared to what I had to do\.


##### **Add Events**

Add events depending on your bot setup

An **event** on the Lark Developer Platform is a notification that Lark sends to your bot whenever something happens, such as a new message being received, a message being recalled, or someone joining a group\. You subscribe only to the events your bot needs, and when those events occur, Lark automatically sends the event data to your app's **Request URL** \(webhook\)\. Your bot doesn't trigger these events, it simply receives notifications\.

You can refer to my setup as an example\.

For instance:

- **`im.message.recall`** — Human\-readable event name

- **`im.message.recalled_v1`** — Actual event type received in the JSON payload

I subscribed to the **`im.message.recall`** event because I need to detect when someone recalls the overview sent by my bot to group chat\.


If you remember the feature in my bot, whenever the sent overview is recalled, the bot automatically restores it as a draft\. This event is what makes that possible\. Once the overview message is recalled, Lark notifies my bot through the webhook, and my bot then proceeds to restore the recalled overview back into a draft\.

![image\.png](Images_attachments/image%2016.png)

**Encryption Strategy**

Since I selected **Developer's Server**, we also needed to choose an encryption strategy for security

The **Encrypt Key** is blank for the first time, simply click the **Reload** button\.

![f287ee05\-1e1f\-4067\-8140\-de74eb7e408f\.jpeg](Images_attachments/f287ee05-1e1f-4067-8140-de74eb7e408f.jpeg)

Why do you need to set encryption strategy ? it makes sure the request is really from Lark, and keeps the data unreadable to anyone else while it's in transit


Since we will use this for encryption and protection of every inbound Lark event, we need to implement decryption in our code using `from Crypto.Cipher import AES`\.


Also, make sure the `pycryptodome` package is included in your `requirements.txt`\. Without it, the `Crypto.Cipher` module will not be available, and the application will fail when attempting to decrypt incoming events\.

**Pycryptodome in package**

![3ed72b51\-9f8c\-42d0\-8103\-81bb5c8a81ab\.jpeg](Images_attachments/3ed72b51-9f8c-42d0-8103-81bb5c8a81ab.jpeg)



**Sample code inside including Crypto\.Cipher import AES**

![2fd09d2c\-a2c5\-4f1b\-a57d\-78b8a69861d0\.jpeg](Images_attachments/2fd09d2c-a2c5-4f1b-a57d-78b8a69861d0.jpeg)

```Python
def decrypt_lark_event(encrypted_b64, encrypt_key):
    key = hashlib.sha256(encrypt_key.encode("utf-8")).digest()  
    raw = base64.b64decode(encrypted_b64)                       
    cipher = AES.new(key, AES.MODE_CBC, iv=raw[:16])             
    pt = cipher.decrypt(raw[16:])                              
    return json.loads(pt[:-pt[-1]].decode("utf-8"))           
```


Once done, you can put your domain in the **request url** field for webhook mode \(https://mybot\.ink/lark/webhook\), as configured in the **Configure Domain** section above\. This allows Lark to send event notifications to developer's server\.

![804b1be9\-37af\-41b7\-95ae\-30b0e4e308ab\.jpeg](Images_attachments/804b1be9-37af-41b7-95ae-30b0e4e308ab.jpeg)

Then click **Save**\. If you encounter an error such as **"Challenge code didn't get response"**, don't worry\.

In most cases, this error occurs because the JSON response format in your code does not match Lark's expected format for the Request URL validation in Subscription Mode\.

There are also other errors you might encounter during this process\. Check your application logs to identify the root cause\. If you're still unable to resolve the issue, you can ask Claude for help, especially since you've already integrated Claude with your IDE\.


#### **Callback Configuration**

You can follow the same steps you completed in the Event Configuration section\. Simply go to the Callback Configuration section, select Subscription Mode, choose Developer's Server, and enter the same webhook Request URL:`https://mybot.ink/lark/webhook`

![ad4b0e04\-f6b0\-4f04\-83c2\-6cf18a8c96f6\.jpeg](Images_attachments/ad4b0e04-f6b0-4f04-83c2-6cf18a8c96f6.jpeg)

##### **Add Callback**

Add callback `card.action.trigger`

![image\.png](Images_attachments/image%2019.png)

I configured the **Callback Configuration** for the `card.action.trigger` event so that the buttons on my interactive cards can trigger functions, such as **Generate Overview**\.

### 
**Adding Permission \& Scopes**

Go to the Permissions \& Scopes section then click the "add permission scopes to app" button

![f74111cb\-2b4b\-47a0\-9ef0\-a4f1192f8eae\.jpeg](Images_attachments/f74111cb-2b4b-47a0-9ef0-a4f1192f8eae.jpeg)

There is another way to add permissions\. Click **Batch Actions**, then select **Batch Import/Export**\.

![7321eee9\-6c67\-4452\-9016\-9e215b61576e\.jpeg](Images_attachments/7321eee9-6c67-4452-9016-9e215b61576e.jpeg)

![image\.png](Images_attachments/image.png)

You can simply add the required scopes here by pasting them into the field\.

![image\.png](Images_attachments/image%2017.png)

By the way, these are all the scopes currently configured for my Lark app \(bot\)\.

```Bash
{
  "scopes": {
    "tenant": [
      "bitable:app",
      "bitable:app:readonly",
      "contact:contact.base:readonly",
      "contact:user.base:readonly",
      "contact:user.employee_id:readonly",
      "docs:document:copy",
      "docs:permission.member:create",
      "docs:permission.member:update",
      "docx:document",
      "docx:document:create",
      "docx:document:readonly",
      "docx:document:write_only",
      "drive:drive",
      "drive:drive.metadata:readonly",
      "drive:drive.search:readonly",
      "drive:file",
      "drive:file:readonly",
      "event:ip_list",
      "im:chat.members:read",
      "im:chat:readonly",
      "im:message",
      "im:message.group_at_msg:readonly",
      "im:message.group_msg",
      "im:message.group_msg:readonly",
      "im:message.p2p_msg:readonly",
      "im:message.urgent",
      "im:message.urgent:phone",
      "im:message.urgent:sms",
      "im:message:send_as_bot",
      "im:resource",
      "sheets:spreadsheet",
      "sheets:spreadsheet:readonly",
      "vc:export",
      "vc:meeting",
      "vc:meeting.meetingevent:read",
      "vc:meeting:readonly",
      "vc:record:readonly",
      "vc:reserve",
      "vc:reserve:readonly",
      "wiki:wiki",
      "wiki:wiki:readonly"
    ],
    "user": [
      "docs:permission.member:create",
      "docs:permission.member:update",
      "docx:document:create",
      "im:message",
      "offline_access",
      "vc:meeting",
      "vc:meeting:readonly",
      "vc:record",
      "vc:reserve"
    ]
  }
}
```


**Events** — notifications Lark sends your bot when something happens \(message received, message recalled, etc\.\)\. One\-way, informational only — your bot doesn't act, it just gets told\.


**Callbacks** — same as events but tied to interactions with things you built, like card buttons \(`card.action.trigger`\)\. Fires when a user clicks a button on your card; your bot usually needs to respond right away\.


**Scopes** — permissions that control what APIs your bot is *allowed to call* \(send message, recall message, etc\.\)\. Not a notification, this is about authorization to act\.


### **Security Groups Inbound rule \(Outbound events from lark\)**


In the Permissions \& Scopes section , add event:ip\_list 

![4d587b9f\-7d15\-4e71\-9c28\-b39f9ea2ab65\.jpeg](Images_attachments/4d587b9f-7d15-4e71-9c28-b39f9ea2ab65.jpeg)


**SSH to your server **

```Bash
ssh -i ~/path/to/your-key.pem root@<server-ip>
```


**Execute these commands**

In these curl commands you need to put your app id and app secret of your lark app

```Bash
curl -s -X POST 'https://open-sg.larksuite.com/open-apis/auth/v3/tenant_access_token/internal'   -H 'Content-Type: application/json'   -d '{"app_id":"your_lark_appid","app_secret":"your_lark_appsecret"}'

```

![24b5c976\-15f8\-4854\-be01\-2c5caa20152f\.jpeg](Images_attachments/24b5c976-15f8-4854-be01-2c5caa20152f.jpeg)

This will be the result\. We only need to retrieve the value of `tenant_access_token`\.

![image\.png](Images_attachments/image%206.png)


Run the following command\. It will list the outbound IP addresses from Lark\. Don't forget to include the tenant access token\.

```Bash
curl -s "https://open-sg.larksuite.com/open-apis/event/v1/outbound_ip?page_size=50"   -H "Authorization: Bearer the_tenant_accesstoken_we_generate"

```

![a1d54705\-24bb\-4532\-8d12\-fb9e7bd5f185\.jpeg](Images_attachments/a1d54705-24bb-4532-8d12-fb9e7bd5f185.jpeg)


Once command is executed, we will see the list of outbound ip addresses from lark

![image\.png](Images_attachments/image%208.png)

```Bash
{"ip_list":["3.225.193.57","34.196.227.34","123.58.10.238","123.58.10.239","220.243.131.172","220.243.131.173","101.126.59.7","101.126.59.8","101.126.59.9","52.77.167.223","54.251.9.210"]}
```


**Go back to ALIBABA cloud on ECS console section **

On your ECS \(your server\) \> select Security Groups

![c320259b\-778a\-407a\-b103\-111dc215f872\.jpeg](Images_attachments/c320259b-778a-407a-b103-111dc215f872.jpeg)

**Click manage rules **

![3d68b78f\-4268\-49b8\-9abd\-99765feaea6c\.jpeg](Images_attachments/3d68b78f-4268-49b8-9abd-99765feaea6c.jpeg)

**Select inbound rules \> then add rule**

![1badfc58\-5078\-4f77\-b76d\-660a6a2b181d\.jpeg](Images_attachments/1badfc58-5078-4f77-b76d-660a6a2b181d.jpeg)

When adding an inbound rule, you can refer to the following details:

- **Source** – Use the IP addresses you obtained from the command above\.

- **Destination Port** – Set it to **443**, since Lark only accepts HTTPS connections\.

- **Description** – You can enter any description you prefer\.

![d40575c7\-569d\-47e7\-b411\-c5b95e0365df\.jpeg](Images_attachments/d40575c7-569d-47e7-b411-c5b95e0365df.jpeg)

![28c3b7ca\-664f\-4891\-b499\-ea00f25d9560\.jpeg](Images_attachments/28c3b7ca-664f-4891-b499-ea00f25d9560.jpeg)



## **CLAUDE \(LLM\)**

In my setup, I use Claude to help identify phrases and analyze screenshots in the overview\. The bot also uses Claude to summarize the entire P0 session and perform other AI\-powered tasks\.


Since we already completed the Claude setup, this was covered in the **Deployment** section above\.

We're using **login authentication** instead of an **Anthropic API key**\.

Now, go back to your VS Code terminal



Use command
**claude setup\-token**

![img\_v3\_0213k\_c3b7066d\-cd56\-4d95\-a387\-584bb1b39bhu\.jpg](Images_attachments/img_v3_0213k_c3b7066d-cd56-4d95-a387-584bb1b39bhu.jpg)

Sign in with our Claude subscription\.


Copy the generated OAuth token\.

Then put it in your \.env file 

**ANTHROPIC\_AUTH\_TOKEN**=\<your\_oauth\_token\>

**ANTHROPIC\_MODEL**=claude\-sonnet\-5 \#depends on model you wanted to use


**Restart service **

```Bash
systemctl restart yoursystemd.service
```

```Bash
journalctl -u lark-ops-ai --no-pager | grep -i "claude_auth\|anthropic" | tail
```

![image\.png](Images_attachments/image%205.png)


Before proceeding with this setup, make sure you've already instructed Claude to implement this configuration\.

The Claude LLM in this setup authenticates through a subscription login token
rather than an Anthropic API key\. The Claude auth setup is written up separately
in the knowledge base\.



## **Actual Flow After Completing the Setup**

![image\.png](Images_attachments/image%2020.png)


You can also watch this video for a simpler and more straightforward guide to setting up a Lark bot with AI\.

[https://www.youtube.com/watch?v=srSnUC8sioY&t=154s]()

