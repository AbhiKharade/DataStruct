const shouldUseAI = (text) => {
    const lines = text.split('\n').map(l => l.trim()).filter(l => l);
    console.log("Total lines:", lines.length);
    
    // 1. Is it a CSV?
    if (lines.length > 1 && lines[0].includes(',')) {
      const commaCount = lines[0].split(',').length;
      if (commaCount > 2) {
        let validRows = 0;
        for(let i = 1; i < Math.min(lines.length, 10); i++) {
          if (lines[i].split(',').length === commaCount) validRows++;
        }
        if (validRows > 0) {
          console.log("Matched CSV");
          return false; // Mostly CSV, use local
        }
      }
    }
    
    // 2. Is it a pipe-separated table?
    const pipeLines = lines.filter(l => l.includes('|'));
    console.log("Pipe lines:", pipeLines.length);
    if (pipeLines.length > 2) {
      console.log("Matched Pipes");
      return false;
    }
    
    // 3. Does it have structured key-value pairs?
    const kvLines = lines.filter(l => l.includes(':') && !l.startsWith('http'));
    console.log("KV lines:", kvLines.length);
    if (kvLines.length > Math.min(lines.length * 0.3, 5)) {
      console.log("Matched KV");
      return false; 
    }
    
    // Default to AI for messy, unstructured data
    console.log("Matched AI");
    return true;
};

const resumeText = `[
  {
    "page_number": 1,
    "text": "Abhishek Kharade\\nabhi027446@gmail.com  |  8983295225  |  Daund, Maharashtra  |  linkedin.com/in/abhishek-kharade-12637b31b  |  github.com/abhikharade\\nOBJECTIVE\\nAI & Data Science undergraduate focused on explainable machine learning and decision-support systems. Experienced in building end-to-end ML pipelines and full-stack system designs — from data preprocessing and model development to production-ready system architecture.\\nSKILLS\\nPython, Pandas, NumPy, Matplotlib, Scikit-learn, Data Analysis, Exploratory Data Analysis (EDA), Data Preprocessing, Feature Engineering, MySQL, MongoDB, Microsoft Excel, QR Code Integration, Classification Algorithms, Machine Learning Model Development, System Design\\nPROJECT EXPERIENCE\\nAA-BIDS — AI-Assisted Business Intelligence Decision Support System   (Academic Project)\\nDesigned an explainable analytics pipeline (Analytics → Rules → Signals → Decisions → Simulation → Explanation) combining LLM reasoning with deterministic business logic for human-in-the-loop decision-making.\\nBuilt a What-If simulation module with editable assumptions and reproducible scenario outcomes, feeding an integrated, interactive dashboard.\\nBenchmarked the system against Power BI + Copilot, Tableau + Pulse, Qlik Sense, ThoughtSpot, and IBM Cognos Analytics to define a differentiated, education-focused positioning.\\nSmart College Management System (SCMS)   (Academic Project, In Progress)\\nDesigned the full feature tree and system architecture for a college management platform covering attendance, curriculum, and records management.\\nEngineered an anti-proxy attendance concept using rotating QR codes, GPS geofencing, and mock-location detection.\\nConducted a competitive analysis against Fedena, Creatrix Campus, ERPNext, MasterSoft, and Ellucian to define product differentiation.\\nSales Analysis & Customer Churn Prediction\\nPerformed exploratory data analysis (EDA) on sales data to identify trends and customer purchasing behavior.\\nBuilt a machine learning classification model to predict customer churn, using Pandas, Matplotlib, and Seaborn for preprocessing, feature engineering, and visualization.\\nTitanic Survival Prediction\\nDeveloped a machine learning model to predict passenger survival using the Titanic dataset, applying data preprocessing, feature engineering, and multiple classification algorithms.\\nImproved prediction accuracy through systematic feature selection and model tuning.\\nEDUCATION\\nB.Tech in Artificial Intelligence & Data Science\\t2027\\nS.B. Patil College of Engineering, Indapur, Maharashtra  —  Coursework: Machine Learning, Data Analysis, Database Management Systems, Python Programming\\n12th (HSC) in Science\\t2023\\nShri Gopinath Secondary Higher Secondary & Technical School, Varvand, Maharashtra\\n10th (SSC)\\t2021\\nShri Gopinath Secondary Higher Secondary & Technical School, Varvand, Maharashtra\\nCERTIFICATIONS AND TRAINING\\nPython for Data Science — NPTEL, IIT Madras\\nDatabase Management System — NPTEL, IIT Madras",
    "confidence": 1,
    "tables": []
  }
]`;

console.log(shouldUseAI(resumeText));
