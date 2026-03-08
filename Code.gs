// Google Apps Script Backend for HMIS Application
// Save this file as Code.gs in your Apps Script project

function doGet(e) {
  return handleResponse(() => {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var patientsSheet = ss.getSheetByName('Patients');
    var bedsSheet = ss.getSheetByName('Beds');
    
    // Auto-create sheets if they don't exist
    if (!patientsSheet) {
      patientsSheet = ss.insertSheet('Patients');
      patientsSheet.appendRow(['id', 'name', 'mrn', 'gender', 'status']);
    }
    if (!bedsSheet) {
      bedsSheet = ss.insertSheet('Beds');
      bedsSheet.appendRow(['id', 'name', 'dept', 'gender', 'isOccupied', 'patientId']);
    }
    
    var patients = getSheetData(patientsSheet);
    var beds = getSheetData(bedsSheet);
    
    return { patients: patients, beds: beds };
  });
}

function doPost(e) {
  return handleResponse(() => {
    var payload = JSON.parse(e.postData.contents);
    var action = payload.action;
    
    if (action === 'saveState') {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      var patientsSheet = ss.getSheetByName('Patients');
      var bedsSheet = ss.getSheetByName('Beds');
      
      // Update Patients Sheet
      if (payload.patients) {
        setSheetData(patientsSheet, payload.patients, ['id', 'name', 'mrn', 'gender', 'status']);
      }
      
      // Update Beds Sheet
      if (payload.beds) {
        setSheetData(bedsSheet, payload.beds, ['id', 'name', 'dept', 'gender', 'isOccupied', 'patientId']);
      }
      
      return { success: true, message: 'State saved successfully' };
    }
    
    throw new Error('Invalid action');
  });
}

// Helper: Converts sheet rows to objects
function getSheetData(sheet) {
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return []; // Empty or just headers
  
  var headers = data[0];
  var rows = data.slice(1);
  
  return rows.map(function(row) {
    var obj = {};
    headers.forEach(function(header, index) {
      obj[header] = row[index];
    });
    
    // Parse booleans correctly
    if (obj.isOccupied === 'true' || obj.isOccupied === true) obj.isOccupied = true;
    else if (obj.isOccupied === 'false' || obj.isOccupied === false) obj.isOccupied = false;
    else if (typeof obj.isOccupied === 'string' && obj.isOccupied.trim() === '') obj.isOccupied = false;
    
    return obj;
  });
}

// Helper: Overwrites sheet with new data
function setSheetData(sheet, dataArray, headers) {
  sheet.clear();
  sheet.appendRow(headers);
  
  if (dataArray && dataArray.length > 0) {
    var rows = dataArray.map(function(item) {
      return headers.map(function(header) {
        return item[header] !== undefined && item[header] !== null ? item[header] : '';
      });
    });
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

// Wrapper for JSON responses and CORS headers
function handleResponse(callback) {
  try {
    var result = callback();
    return ContentService.createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ error: error.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
