const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const mongoose = require('mongoose');
const xlsx = require('xlsx');

const Agent = require('../models/Agent');
const User = require('../models/User');
const UserAccount = require('../models/UserAccount');
const LOB = require('../models/LOB');
const Carrier = require('../models/Carrier');
const Policy = require('../models/Policy');

const normalizeRow = (row) => {
  const normalized = {};
  for (const [key, value] of Object.entries(row)) {
    normalized[key.trim().toLowerCase()] = value;
  }
  return normalized;
};

const pick = (row, ...keys) => {
  for (const key of keys) {
    const val = row[key.toLowerCase()];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return typeof val === 'string' ? val.trim() : val;
    }
  }
  return undefined;
};

const parseDate = (value) => {
  if (!value) return undefined;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value;
  if (typeof value === 'number') {
    const parsed = xlsx.SSF.parse_date_code(value);
    if (parsed) {
      return new Date(Date.UTC(parsed.y, parsed.m - 1, parsed.d));
    }
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

const processFile = async () => {
  const { filePath, mongoUri } = workerData;

  try {
    await mongoose.connect(mongoUri);

    const workbook = xlsx.readFile(filePath, { cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Uploaded file contains no sheets');
    }

    const rawRows = xlsx.utils.sheet_to_json(workbook.Sheets[firstSheetName], { defval: '' });

    const agentCache = new Map();
    const lobCache = new Map();
    const carrierCache = new Map();
    const userCache = new Map();
    const accountCache = new Map();

    const policiesToInsert = [];
    let skippedRows = 0;

    for (const raw of rawRows) {
      const row = normalizeRow(raw);

      const agentName = pick(row, 'agentName', 'agent', 'agent_name');
      const firstName = pick(row, 'firstName', 'firstname', 'first_name', 'user_name');
      const accountName = pick(row, 'accountName', 'account_name', 'account');
      const categoryName = pick(row, 'category_name', 'categoryName', 'lob', 'policy_type');
      const companyName = pick(row, 'company_name', 'companyName', 'carrier', 'company');
      const policyNumber = pick(row, 'policyNumber', 'policy_number', 'policy_no');

      if (!firstName || !categoryName || !companyName || !policyNumber) {
        skippedRows += 1;
        continue;
      }

      let agentDoc = null;
      if (agentName) {
        if (!agentCache.has(agentName)) {
          agentDoc = await Agent.findOneAndUpdate(
            { agentName },
            { $setOnInsert: { agentName } },
            { upsert: true, new: true }
          );
          agentCache.set(agentName, agentDoc);
        } else {
          agentDoc = agentCache.get(agentName);
        }
      }

      if (!lobCache.has(categoryName)) {
        const lobDoc = await LOB.findOneAndUpdate(
          { category_name: categoryName },
          { $setOnInsert: { category_name: categoryName } },
          { upsert: true, new: true }
        );
        lobCache.set(categoryName, lobDoc);
      }
      const lobDoc = lobCache.get(categoryName);

      if (!carrierCache.has(companyName)) {
        const carrierDoc = await Carrier.findOneAndUpdate(
          { company_name: companyName },
          { $setOnInsert: { company_name: companyName } },
          { upsert: true, new: true }
        );
        carrierCache.set(companyName, carrierDoc);
      }
      const carrierDoc = carrierCache.get(companyName);

      const email = pick(row, 'email');
      const phone = pick(row, 'phone', 'phone_number');
      const userKey = email || `${firstName}|${phone || ''}`;

      if (!userCache.has(userKey)) {
        const userFilter = email ? { email: String(email).toLowerCase() } : { firstName, phone };
        const userData = {
          firstName,
          DOB: parseDate(pick(row, 'DOB', 'dob', 'date_of_birth')),
          address: pick(row, 'address'),
          phone: phone ? String(phone) : undefined,
          state: pick(row, 'state'),
          zipCode: pick(row, 'zipCode', 'zip', 'zip_code')
            ? String(pick(row, 'zipCode', 'zip', 'zip_code'))
            : undefined,
          email: email ? String(email).toLowerCase() : undefined,
          gender: pick(row, 'gender'),
          userType: pick(row, 'userType', 'user_type'),
          agentId: agentDoc ? agentDoc._id : undefined,
        };

        const userDoc = await User.findOneAndUpdate(
          userFilter,
          { $setOnInsert: userData },
          { upsert: true, new: true }
        );
        userCache.set(userKey, userDoc);
      }
      const userDoc = userCache.get(userKey);

      if (accountName) {
        const accountKey = `${accountName}|${userDoc._id}`;
        if (!accountCache.has(accountKey)) {
          const accountDoc = await UserAccount.findOneAndUpdate(
            { accountName, userId: userDoc._id },
            { $setOnInsert: { accountName, userId: userDoc._id } },
            { upsert: true, new: true }
          );
          accountCache.set(accountKey, accountDoc);
        }
      }

      policiesToInsert.push({
        policyNumber: String(policyNumber),
        startDate: parseDate(pick(row, 'startDate', 'policy_start_date', 'start_date')),
        endDate: parseDate(pick(row, 'endDate', 'policy_end_date', 'end_date')),
        userId: userDoc._id,
        categoryId: lobDoc._id,
        companyId: carrierDoc._id,
      });
    }

    let insertedPolicies = 0;
    if (policiesToInsert.length > 0) {
      const result = await Policy.insertMany(policiesToInsert, { ordered: false });
      insertedPolicies = result.length;
    }

    parentPort.postMessage({
      success: true,
      summary: {
        totalRows: rawRows.length,
        insertedPolicies,
        skippedRows,
        agents: agentCache.size,
        users: userCache.size,
        userAccounts: accountCache.size,
        lobs: lobCache.size,
        carriers: carrierCache.size,
      },
    });
  } catch (error) {
    parentPort.postMessage({
      success: false,
      error: error.message,
    });
  } finally {
    await mongoose.disconnect().catch(() => {});
    await fs.promises.unlink(filePath).catch(() => {});
  }
};

processFile();
