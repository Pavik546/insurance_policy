# Insurance Policy API

A Node.js, Express, and MongoDB (Mongoose) backend for importing insurance policy spreadsheets (`XLSX`/`CSV`) using Worker Threads, searching and aggregating policy records, monitoring real-time CPU utilization with automatic server restart, and scheduling messages for future database insertion.

---

## Tech Stack

- **Runtime & Framework**: Node.js, Express 5
- **Database & ODM**: MongoDB Atlas, Mongoose 9
- **File Upload & Parsing**: Multer, `xlsx`, Node.js `worker_threads`
- **Monitoring & Scheduling**: `systeminformation`, `node-cron`

---

## Project Structure

```text
insurance-policy-api/
├── config/
│   └── db.js                   # MongoDB connection helper
├── controllers/
│   ├── messageController.js    # Schedule & list messages
│   ├── policyController.js     # Search & aggregate policies
│   └── uploadController.js     # Spawns worker thread for file import
├── middleware/
│   └── upload.js               # Multer storage & .xlsx/.xls/.csv filter
├── models/
│   ├── Agent.js                # Agent schema (agents)
│   ├── Carrier.js              # Policy carrier schema (carriers)
│   ├── LOB.js                  # Policy category / LOB schema (lobs)
│   ├── Message.js              # Inserted scheduled messages (messages)
│   ├── Policy.js               # Policy schema (policies)
│   ├── ScheduledMessage.js     # Pending/completed schedule jobs (scheduledmessages)
│   ├── User.js                 # User schema (users)
│   └── UserAccount.js          # User account schema (useraccounts)
├── routes/
│   ├── messageRoutes.js
│   ├── policyRoutes.js
│   └── uploadRoutes.js
├── services/
│   └── cpuMonitor.js           # Real-time CPU monitor & auto-restart (>= 70%)
├── uploads/                    # Temporary uploaded files
├── workers/
│   ├── importWorker.js         # Worker thread for XLSX/CSV parsing & DB insert
│   └── schedulerWorker.js      # Cron worker for scheduled message insertion
├── .env
├── .gitignore
├── data.csv                    # Sample CSV file for testing uploads
├── package.json
└── server.js
```

---

## Setup & Installation

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables** in `.env`:
   ```env
   PORT=5000
   MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/insurance_policy_db?retryWrites=true&w=majority
   ```
   Optional CPU monitor overrides:
   ```env
   CPU_THRESHOLD=70
   CPU_CHECK_INTERVAL_MS=5000
   ```

3. **Start the server**:
   ```bash
   node server.js
   ```
   On startup, the server connects to MongoDB, ensures all Mongoose collections exist, starts the CPU monitor, and starts the message scheduler worker.

---

## MongoDB Collections

| Model | Collection | Key Fields |
| :--- | :--- | :--- |
| `Agent` | `agents` | `agentName` |
| `User` | `users` | `firstName`, `DOB`, `address`, `phone`, `state`, `zipCode`, `email`, `gender`, `userType`, `agentId` (ref `Agent`) |
| `UserAccount` | `useraccounts` | `accountName`, `userId` (ref `User`) |
| `LOB` | `lobs` | `category_name` |
| `Carrier` | `carriers` | `company_name` |
| `Policy` | `policies` | `policyNumber`, `startDate`, `endDate`, `userId` (ref `User`), `categoryId` (ref `LOB`), `companyId` (ref `Carrier`) |
| `ScheduledMessage` | `scheduledmessages` | `message`, `day`, `time`, `scheduledAt`, `status`, `executedAt` |
| `Message` | `messages` | `message`, `scheduledDay`, `scheduledTime`, `scheduledFor`, `insertedAt` |

---

## API Endpoints

### Task 1

#### 1. Upload XLSX / CSV Data (Worker Threads)
- **Endpoint**: `POST /api/upload`
- **Content-Type**: `multipart/form-data`
- **Form Field**: `file` (`.xlsx`, `.xls`, or `.csv`)
- **Behavior**: Saves the file temporarily with Multer and spawns `workers/importWorker.js` via `worker_threads` to parse rows, upsert `Agent`, `LOB`, `Carrier`, `User`, and `UserAccount` records, bulk-insert `Policy` documents, and delete the temporary file.

```bash
curl -X POST http://localhost:5000/api/upload -F "file=@data.csv"
```

#### 2. Search Policies by Username
- **Endpoints**:
  - `GET /api/policies/search?username=<name>`
  - `GET /api/policies/search/:username`
- **Behavior**: Case-insensitive search on `User.firstName`, returning matching `Policy` records with populated `userId` (including `agentId`), `categoryId`, and `companyId`.

```bash
curl "http://localhost:5000/api/policies/search?username=John"
```

#### 3. Aggregated Policies by Each User
- **Endpoints**:
  - `GET /api/policies/aggregated-by-user`
  - `GET /api/policies/aggregate`
- **Behavior**: Uses `Policy.aggregate()` with `$lookup` and `$group` to return each user's details, `totalPolicies` count, and list of policies.

```bash
curl http://localhost:5000/api/policies/aggregated-by-user
```

---

### Task 2

#### 1. Real-Time CPU Utilization Monitor & Auto-Restart
- Implemented in `services/cpuMonitor.js` using `systeminformation` (`si.currentLoad()`).
- Checks CPU load every 5 seconds. When CPU usage reaches **70% or higher**, it gracefully closes the HTTP server and MongoDB connection, spawns a detached replacement Node.js process, and exits the current process.

#### 2. Schedule Message Insertion by Day & Time
- **Schedule Endpoint**: `POST /api/messages/schedule` (alias: `POST /api/messages`)
- **List Inserted Messages**: `GET /api/messages`
- **Body Parameters**:
  - `message` (string, required)
  - `day` (string, required — `YYYY-MM-DD` or weekday name such as `Monday`)
  - `time` (string, required — `HH:mm`, `HH:mm:ss`, or `hh:mm AM/PM`)
- **Behavior**: Stores the job in `scheduledmessages`. `workers/schedulerWorker.js` checks every 10 seconds via `node-cron` and inserts due messages into the `messages` collection at the scheduled day and time.

```bash
curl -X POST http://localhost:5000/api/messages/schedule \
  -H "Content-Type: application/json" \
  -d '{"message":"Policy renewal reminder","day":"2026-12-23","time":"15:30"}'
```

```bash
curl http://localhost:5000/api/messages
```
