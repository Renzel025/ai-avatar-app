# Automation to monitor streaming data/config for Baccarat encoders

Project plan 
[Project planning](https://casinoplus.sg.larksuite.com/wiki/XtHhwrUNri40VJk45nMlbPBogkh)

This documentation describes the architecture of this automation, how it works and how it was deployed\.

# **ARCHITECTURE**

![image\.png](Images_attachments/image%204.png)



# **How does it Works **


The script sends a notification to the lark group chat every Tuesday and Thursday at 7:00 AM\.

When triggered, the script collects information from the encoders through API calls and stores the required data in a document\. The data is then used by our custom application for monitoring and reporting purposes\.

### 
**Notification**

In this notification, you can see the details of the encoders that have been successfully recorded, as well as the encoders that were unreachable when our script attempted to retrieve their data\.

![image\.png](Images_attachments/image%206.png)

### 
**BOT commands **

@mention the bot and type the command

**update**  \- Shows recorded / not\-recorded status per studio and tab, from the last monitor run\.  

![Screenshot 2026\-06\-23 at 12\.05\.47 PM\.png](Images_attachments/Screenshot%202026-06-23%20at%2012.05.47 PM.png)

**curl** \-  Re\-curls every unreachable encoder and reports which are now reachable or still down\.  

![image\.png](Images_attachments/image%202.png)

**pc / sdk ** \- Lists recorded / not\-recorded encoders for that tab\.   

![Screenshot 2026\-06\-23 at 12\.07\.30 PM\.png](Images_attachments/Screenshot%202026-06-23%20at%2012.07.30 PM.png)

![image\.png](Images_attachments/image%205.png)


**pc \<encoderID\> / sdk \<encoderID\>  \-  **sends the encoder details of data recorded on mentioned encoder including the agora \+ SDK TRTC fields   \(RoomID, UserID, SDKAppID, PrivateMapKey, Usersig\) across all 3 streams\. \(Mainstream , Substream1 , Substream2\)

![Screenshot 2026\-06\-23 at 12\.09\.03 PM\.png](Images_attachments/Screenshot%202026-06-23%20at%2012.09.03 PM.png)

![image\.png](Images_attachments/image.png)


**usersig \<encoderID\>**  \- Returns one specific field for all 3 streams, live from the encoder\.   Also works with: userid, sdkappid, privatemapkey, roomid just combined it with encoder ID


![Screenshot 2026\-06\-23 at 12\.10\.02 PM\.png](Images_attachments/Screenshot%202026-06-23%20at%2012.10.02 PM.png)


Files where bot recorded the data

Studio sheets
[Stots Baccarat](https://casinoplus.sg.larksuite.com/sheets/MSqKsnuXzh704Kt2BIMlg7vlgec?sheet=1sIyLi) 
[Lavie Baccarat](https://casinoplus.sg.larksuite.com/sheets/GYvOsizYJhEmPKtPuEwlrAWOgDo?sheet=0kuxDh)
[Dheights Baccarat](https://casinoplus.sg.larksuite.com/sheets/V03RsV3THhlAfjtq2RNlSRIpgAd?sheet=1hgoah)
[Newport Baccarat](https://casinoplus.sg.larksuite.com/sheets/BH6NsmhkOhwWB4tBQEdlK1IwgZf?sheet=1Lpzfl)


# **SETUP**


**SCRIPTS**

SSH to OTG prod server 

**Install git**
sudo yum install \-y git python38

**Clone the repo**
cd /opt

sudo git clone https://github\.com/Renzel025/curlencoder\.git

cd /opt/curlencoder

Files inside the repo

![image\.png](Images_attachments/image%203.png)


**Create the env files, make a new copy and rename**

cp encoder\_monitor\.env\.example encoder\_monitor\.env \&\& chmod 600 encoder\_monitor\.env

cp lark\_ai\_bot\.env\.example     lark\_ai\_bot\.env     \&\& chmod 600 lark\_ai\_bot\.env


# **LARK CUSTOM APP **

**Create a lark custom app**

In the Lark Developer Console
Locate the credentials section of your custom app

Get your APP ID and APP Secret and paste both your env files on server

**encoder\_monitor\.env** 

export LARK\_APP\_ID="" 

export LARK\_APP\_SECRET=""


**lark\_ai\_bot\.env**

export LARK\_APP\_ID=""

export LARK\_APP\_SECRET=""

**Permission and Scopes**
Go back to lark developer console go to section permission and scopes
Add these scopes

`im:message`, `im:message:send_as_bot`, `im:message.reaction:write`,

`im:message.group_at_msg:readonly`, `im:message.p2p_msg:readonly`, `sheets:spreadsheet`

**Events \& Callbacks**
In section Events \& Callbacks
Add an event 
**im\.message\.receive\_v1**

**Enable the bot feature on Lark developer console**
add the bot to a specific group chat

**On the sheets you created for different studios**
Give the bot access to it \- add your custom app 

Studio sheets
[Stots Baccarat](https://casinoplus.sg.larksuite.com/sheets/MSqKsnuXzh704Kt2BIMlg7vlgec?sheet=1sIyLi) 
[Lavie Baccarat](https://casinoplus.sg.larksuite.com/sheets/GYvOsizYJhEmPKtPuEwlrAWOgDo?sheet=0kuxDh)
[Dheights Baccarat](https://casinoplus.sg.larksuite.com/sheets/V03RsV3THhlAfjtq2RNlSRIpgAd?sheet=1hgoah)
[Newport Baccarat](https://casinoplus.sg.larksuite.com/sheets/BH6NsmhkOhwWB4tBQEdlK1IwgZf?sheet=1Lpzfl)


# **Monitor Configuration — ****`encoder_monitor.env`**

This file contains all the settings required by the encoder monitor, including Lark credentials, encoder login credentials, and the list of studios to monitor\.


export LARK\_APP\_ID="your\-appid\-from\-lark\-developer\-console"

export LARK\_APP\_SECRET="your\-appsecret\-from\-lark\-developer\-console"

export LARK\_CHAT\_ID="your\-group"                \# OTE group

export ENCODER\_USER="admin"; export ENCODER\_PASS="admin"



export LARK\_STUDIOS="

lavie\|\<Token\-of\-your\-lark\-spreedsheet\>\|\<token\-of\-sheettabs\>\|\<token\-of\-sheettabs\>

stots\|\<Token\-of\-your\-lark\-spreedsheet\>\|\<token\-of\-sheettabs\>\|\<token\-of\-sheettabs\>

dheights\|\<Token\-of\-your\-lark\-spreedsheet\>\|\<token\-of\-sheettabs\>\|\<token\-of\-sheettabs\>

newport\|\<Token\-of\-your\-lark\-spreedsheet\>\|\<token\-of\-sheettabs\>\|\<token\-of\-sheettabs\>

"
Can refer to this

![0b11dfbc\-da81\-41ec\-9608\-4d1b3e0de7b6\.jpeg](Images_attachments/0b11dfbc-da81-41ec-9608-4d1b3e0de7b6.jpeg)


To get each token sheet tab from different spreadsheets, you can use this 
python3 encoder\_monitor\.py list\-tabs \<spreedsheet\-token\>


# **Test the monitoring script \+ schedule the cronjob**

Our monitoring script, `python encoder_monitor.py`, is executed through the `run_monitor.sh` bash script\.


The reason it is set up this way is that we have two separate `.env` files\. The bash script is responsible for 
loading the required environment variables before running the monitoring script\.


**The configuration inside that script:**

cd "$\(dirname "$0"\)" \|\| exit 1

set \-a; \. \./encoder\_monitor\.env; set \+a

exec python3 encoder\_monitor\.py


**Try to run using these commands**

chmod \+x run\_monitor\.sh

\./run\_monitor\.sh

If it works, proceed to create a cronjob

**As planned, it will be triggered by cron by Tuesday and Thursday by 6:59am **

Run this command to schedule our cronjob

\(crontab \-l 2\>/dev/null; echo "59 6 \* \* 2,4 /opt/curlencoder/run\_monitor\.sh \>\> /opt/curlencoder/monitor\.log 2\>\&1"\) \| crontab \-


```Plain Text
59 6 * * 2,4
│  │ │ │ └─ day of week: 2=Tue, 4=Thu  (0=Sun … 6=Sat)
│  │ │ └─── month: any
│  │ └───── day of month: any
│  └─────── hour: 6
└────────── minute: 59
```


To confirm if crontab already exists  
crontab \-l

![image\.png](Images_attachments/image%201.png)

This is what we schedule based on the output \(59 6 \* \* 2,4 /opt/curlencoder/run\_monitor\.sh \>\> /opt/curlencoder/monitor\.log 2\>\&1\)


# **SET UP THE BOT **

The bot will respond on the group chat 

python3\.8 \-m venv /opt/curlencoder/botenv
/opt/curlencoder/botenv/bin/pip install \-r requirements\.txt

**Edit the variables that need to be filled**
nano lark\_ai\_bot\.env


export LARK\_APP\_ID="your\-custom\-appid"

export LARK\_APP\_SECRET="your\-appsecret\-key"


**The bot will be run by the service and systemd must be always on**

cd /opt/curlencoder
sudo cp lark\-ai\-bot\.service /etc/systemd/system/
sudo systemctl daemon\-reload
sudo systemctl enable \-\-now lark\-ai\-bot
sudo systemctl status lark\-ai\-bot

**Check if service is already active**
journalctl \-u lark\-ai\-bot \-f 
sudo systemctl restart lark\-ai\-bot

**Optional if you just wanted your bot to respond like with LLM**

Add your AI credentials

export CHAT\_MODE="llm"

export OPENAI\_API\_KEY="your\-ai\-api\-key"

export OPENAI\_BASE="http:linkbasedofyourAI\.com"

export OPENAI\_MODEL="your\-open\-ai\-model" 

**Then restart again** 

sudo systemctl restart lark\-ai\-bot\`



# 























# 





