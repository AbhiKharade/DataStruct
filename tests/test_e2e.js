import fs from 'fs';

const runE2E = async () => {
  console.log("Running End-to-End Test on http://localhost:8000/process-document...");

  const messyDocument = `
    UNIVERSITY RECORD
    
    Student 101 Name: Rahul Sharma, Year 3, Contact: 9876543210
    Enrolled in: Machine Learning. Passed: Yes
    
    Student 102 Name: Priya Patil, Year 2, Contact: 9876543211
    Enrolled in: Deep Learning. Passed: No
    
    Student 103 Name: Amit, Year 1, Contact: +1-800-555-0199
    Enrolled in: Machine Learning. Passed: Yes
  `;

  fs.writeFileSync('temp_e2e.txt', messyDocument);

  try {
    const formData = new FormData();
    const fileBlob = new Blob([fs.readFileSync('temp_e2e.txt')], { type: 'text/plain' });
    formData.append('file', fileBlob, 'temp_e2e.txt');

    const res = await fetch('http://localhost:8000/process-document', {
      method: 'POST',
      body: formData
    });

    const data = await res.json();
    console.log("Response Status:", res.status);
    
    if (data.status === 'success') {
      console.log("✅ E2E Success!");
      console.log("Document Tables:", Object.keys(data.document_data));
      console.log("Final SQL snippet:", data.finalSQL.substring(0, 300));
    } else {
      console.log("❌ E2E Failed:", data);
    }
  } catch (err) {
    console.error("❌ E2E Request Error:", err);
  } finally {
    if (fs.existsSync('temp_e2e.txt')) fs.unlinkSync('temp_e2e.txt');
  }
};

runE2E();
