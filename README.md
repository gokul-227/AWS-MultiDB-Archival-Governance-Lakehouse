# ArchiveLake - Serverless Multi-Database Archival Platform

## 📖 Overview

**ArchiveLake** is a full-stack, serverless web application built on AWS that provides a centralized, multi-database archival and governance lakehouse solution. It enables users to connect to various relational and NoSQL databases, select tables, and seamlessly archive stale or historical data into an AWS S3 Data Lake in Apache Iceberg format.

### Why ArchiveLake?
As databases grow, performance degrades and storage costs increase. ArchiveLake solves this by allowing organizations to:
* **Reduce Costs**: Move cold data from expensive primary databases (like PostgreSQL, MySQL, Oracle, SQL Server) to cost-effective AWS S3 storage.
* **Maintain Accessibility**: Data archived in S3 is instantly queryable via Amazon Athena using the Apache Iceberg open table format.
* **Ensure Governance**: Apply retention policies, run data validations (row count, schema, checksums), and monitor all archival jobs with centralized trace logs.

## 🚀 Tech Stack

### Frontend
- **React 18** (Vite + TypeScript)
- **Tailwind CSS** (Styling & Layout)
- **Lucide React** (Icons)
- **Axios** (API Requests)

### Backend (Serverless)
- **AWS API Gateway**
- **AWS Lambda** (Python 3.9+)
- **AWS Cognito** (Authentication & Authorization)
- **AWS DynamoDB** (State management for Connections and Logs)
- **AWS Step Functions** (Orchestrating the Archival and Validation workflows)

### Data Lake & Processing
- **Amazon S3** (Data Lake storage)
- **AWS Glue** (Serverless Spark jobs for data extraction, transformation, and Iceberg table creation)
- **Amazon Athena** (Querying archived data directly from S3)
- **AWS KMS** (Encryption at rest for DynamoDB and passwords)

### Infrastructure as Code
- **Terraform** (Automating end-to-end deployment of AWS resources)

---

## 🏗 Serverless Architecture (AWS)

```mermaid
architecture-beta
    group users(cloud)[Users]
    group frontend(logos:react)[Frontend SPA]
    group backend_api(aws:api-gateway)[API & Compute]
    group data_processing(aws:elastic-map-reduce)[Data Extraction & Validation]
    group storage(aws:s3)[Storage & Lakehouse]

    service user(users)[Browser / Admin] in users
    service web(logos:amazon-s3)[S3 Static Hosting] in frontend
    service cdn(aws:cloudfront)[CloudFront] in frontend
    
    service cognito(aws:cognito)[AWS Cognito] in backend_api
    service apigw(aws:api-gateway)[API Gateway] in backend_api
    service lambda(aws:lambda)[AWS Lambda] in backend_api
    service ddb(aws:dynamodb)[DynamoDB] in backend_api
    
    service stepfn(aws:step-functions)[AWS Step Functions] in data_processing
    service glue(aws:glue)[AWS Glue Jobs] in data_processing
    service s3_lake(aws:s3)[S3 Data Lake] in storage
    service athena(aws:athena)[Amazon Athena] in storage

    user:R --> L:web
    web:T --> B:cdn
    user:R --> L:cognito
    user:B --> T:apigw
    apigw:B --> T:lambda
    lambda:L --> R:ddb
    lambda:B --> T:stepfn
    stepfn:B --> T:glue
    glue:R --> L:s3_lake
    athena:L --> R:s3_lake
    lambda:L --> R:athena
```

### Flow of Execution
1. **Authentication:** Users log in securely via **AWS Cognito**.
2. **Configuration:** Database connections and archiving schedules are managed via **API Gateway & Lambda**, then stored in **DynamoDB** (encrypted with **AWS KMS**).
3. **Execution Workflows:** **AWS Step Functions** coordinates the Archival execution triggered by the Lambda logic.
4. **ETL & Data Lakehouse:** **AWS Glue (PySpark)** extracts tables natively via JDBC and writes directly to the **Amazon S3** Data Lake formatted as **Apache Iceberg**.
5. **Data Validation**: A subsequent Glue Validation Job executes against the copied data validating Row Counts, Schemas, and Hash Checksums.
6. **Querying:** Users can query the archived Iceberg tables directly from the ArchiveLake web UI using the **Amazon Athena** Engine.

---

## 📂 Folder Structure

```
Cloud-Data-Archival-Solution/
│── backend/                     # Serverless Backend & Data Processing
│   ├── glue/                    # AWS Glue PySpark Jobs (Archival, Validation, Purge)
│   ├── lambda/                  # AWS Lambda function handlers (API endpoints)
│   └── layers/                  # Lambda Layers (Database connection drivers)
│── frontend/                    # React SPA Frontend
│   ├── public/
│   └── src/
│       ├── components/          # Reusable UI components
│       ├── context/             # React Context for global state (Auth)
│       ├── pages/               # Main application views (Dashboard, etc.)
│       └── services/            # API integration modules
│── screenshots/                 # Application screenshots
│── scripts/                     # Shell scripts
│   └── deploy.sh                # Main automated deployment script
│── terraform/                   # Infrastructure as Code
│   ├── main.tf                  # Provider and backend config
│   ├── * .tf                    # Various modules for S3, Lambda, API Gateway, IAM, etc.
└── README.md                    # Project documentation
```

---

## 🖼 Screenshots

### 1. Dashboard
![Dashboard](screenshots/Dashboard.png)

### 2. Database Connections
![Connections](screenshots/Connections.png)

### 3. Browse & Select Tables
![Browse Tables](screenshots/Browse_Tables.png)

### 4. Archive Jobs Workflow
![Archive Jobs](screenshots/Archive_Jobs.png)

### 5. Execution Logs & Validations
![Logs](screenshots/Logs.png)

### 6. Athena Query Console
![Athena Console](screenshots/Athena_Console.png)

### 7. Settings / Profile
![Settings](screenshots/Settings.png)

### 8. Authentication (Login)
![Login](screenshots/Login.png)

---

## 🛠 Deployment Guide

The entire application can be deployed using a single shell script. It uses Terraform to provision all backend AWS resources and uploads the React frontend to an S3 static website.

### Prerequisites
1. **AWS CLI** installed and configured (`aws configure`) with Administrator permissions.
2. **Terraform** installed (v1.5+).
3. **Node.js & npm** installed (v18+).

### Steps to Deploy

1. Clone the repository and traverse into it:
   ```bash
   git clone https://github.com/your-username/AWS-MultiDB-Archival-Governance-Lakehouse.git
   cd AWS-MultiDB-Archival-Governance-Lakehouse
   ```

2. Give execution permissions to the deployment script:
   ```bash
   chmod +x scripts/deploy.sh
   ```

3. Run the deployment script, passing your email address as an argument (used for the initial Admin user):
   ```bash
   ./scripts/deploy.sh your-email@example.com
   ```

4. **Wait for deployment to finish.** The script will output the Front-end S3 Website URL, API Gateway URL, and send a temporary login password to the provided email. 

5. Go to the URL, login with your email and the temporary password, and set your new permanent password when prompted.

---

## 🗑️ Tear Down / Destroy

To prevent incurring unnecessary AWS charges when you're done experimenting, you can destroy all the resources created by Terraform.

**Note**: Since the S3 Buckets might contain data (logs, React builds, Iceberg files), Terraform will forcefully destroy them if the buckets were configured with `force_destroy = true`.

1. Go to the `terraform/` directory:
   ```bash
   cd terraform
   ```

2. Run the destroy command:
   ```bash
   terraform destroy -auto-approve -var="admin_email=your-email@example.com"
   ```

3. Confirm all resources have been removed from your AWS Management Console.
