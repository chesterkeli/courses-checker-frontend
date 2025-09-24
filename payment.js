document.addEventListener('DOMContentLoaded', function () {
    // Check if PaystackPop is loaded
    if (typeof PaystackPop === 'undefined') {
        console.error("❌ Paystack script not loaded.");
        alert("Error: Unable to load payment system. Please refresh the page.");
        return;
    }

    // Retrieve course data from localStorage
    let userData = null;
    let courseType = localStorage.getItem('courseType') || 'degree'; // Default to 'degree' if not found

    console.log("All localStorage keys:", Object.keys(localStorage));
    console.log("Retrieved courseType from localStorage:", courseType);

    // Determine the storage key based on the course type
    const storageKey = getStorageKey(courseType);
    const data = localStorage.getItem(storageKey);
    console.log(`Raw data from localStorage (key: ${storageKey}):`, data);

    if (data) {
        try {
            userData = JSON.parse(data);
            // Ensure the courseType in the data matches the stored courseType
            if (userData.courseType !== courseType) {
                console.warn("Course type mismatch between stored courseType and data:", courseType, userData.courseType);
            }
            console.log(`✅ Retrieved userData:`, userData);
        } catch (error) {
            console.error(`❌ Error parsing userData:`, error);
            userData = null;
        }
    } else {
        console.error(`❌ No course data found in localStorage under key '${storageKey}'.`);
        alert("Error: No course data found. Please go back and enter your details.");
        return;
    }

    // Additional validation based on course type
    console.log("userData.grades exists:", !!userData.grades);
    console.log("userData.clusterScores exists:", !!userData.clusterScores);
    if (courseType === 'degree') {
        if (!userData.clusterScores) {
            console.error("❌ Missing clusterScores for degree course:", userData);
            alert("Error: Missing cluster scores for degree course. Please go back and enter your cluster scores.");
            return;
        }
    } else {
        // Non-degree course types (kmtc, diploma, certificate, artisan)
        if (!userData.meanGrade) {
            console.error("❌ Missing meanGrade for non-degree course:", userData);
            alert("Error: Missing mean grade for " + courseType + ". Please go back and enter your mean grade.");
            return;
        }
        // Additional checks for specific course types
        if (['diploma', 'certificate', 'artisan'].includes(courseType) && !userData.selectedCounties) {
            console.error(`❌ Missing selectedCounties for ${courseType} course:`, userData);
            alert(`Error: Missing selected counties for ${courseType}. Please go back and select your counties.`);
            return;
        }
        if (['certificate', 'artisan'].includes(courseType) && !userData.selectedFields) {
            console.error(`❌ Missing selectedFields for ${courseType} course:`, userData);
            alert(`Error: Missing selected fields for ${courseType}. Please go back and select your fields of interest.`);
            return;
        }
    }

    // Update modal with course type
    const modalCourseType = document.getElementById("modalCourseType");
    if (modalCourseType) {
        modalCourseType.textContent = courseType.charAt(0).toUpperCase() + courseType.slice(1) + " Courses";
    }

    // Form elements
    const paymentForm = document.getElementById('paymentForm');
    const emailInput = document.getElementById("email-address");
    const kcseInput = document.getElementById("kcse-index");
    const payButton = document.getElementById("payButton");
    const emailError = document.getElementById("email-error");
    const kcseError = document.getElementById("kcse-error");

    // Validate form elements exist
    if (!paymentForm || !emailInput || !kcseInput || !payButton || !emailError || !kcseError) {
        console.error("❌ One or more form elements are missing:", {
            paymentForm: !!paymentForm,
            emailInput: !!emailInput,
            kcseInput: !!kcseInput,
            payButton: !!payButton,
            emailError: !!emailError,
            kcseError: !!kcseError
        });
        alert("Error: Form elements are missing. Please check the page structure.");
        return;
    }

    // Form validation
    function validateForm() {
        let isValid = true;

        // Validate email
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(emailInput.value)) {
            emailError.style.display = "block";
            isValid = false;
        } else {
            emailError.style.display = "none";
        }

        // Validate KCSE index (format: 12345678/2023)
        const kcsePattern = /^\d{11}\/\d{4}$/;
        if (!kcsePattern.test(kcseInput.value)) {
            kcseError.style.display = "block";
            isValid = false;
        } else {
            kcseError.style.display = "none";
        }

        payButton.disabled = !isValid;
        return isValid;
    }

    // Add event listeners for real-time validation
    emailInput.addEventListener("input", validateForm);
    kcseInput.addEventListener("input", validateForm);

    // Initial validation
    validateForm();

    // Attach the payWithPaystack handler to the form
    paymentForm.addEventListener("submit", payWithPaystack, false);

    function payWithPaystack(e) {
        e.preventDefault();

        const email = emailInput.value;
        const kcseIndex = kcseInput.value;
        const amount = 100 * 100; // 100 KES in kobo

        let handler = PaystackPop.setup({
            key: 'pk_test_dd0e7f3ab0f5858e1ec8bc09297a9b240917f595',
            email: email,
            amount: amount,
            currency: 'KES',
            ref: '' + Math.floor((Math.random() * 1000000000) + 1),
            onClose: function () {
                alert('Payment window closed.');
                hideProcessingModal();
            },
            callback: function (response) {
                alert('Payment complete! Reference: ' + response.reference);
                showProcessingModal();

                // Build payload based on course type
                const payload = {
                    courseType: userData.courseType || courseType,
                    grades: userData.grades || {}
                };

                // Add fields common to all course types
                if (userData.meanGrade) {
                    payload.meanGrade = userData.meanGrade;
                }
                if (response.reference) {
                    payload.paymentReference = response.reference;
                    payload.userEmail = email;
                    payload.kcseIndex = kcseIndex;
                    userData.paymentReference = response.reference;
                    // Store the updated userData back to the correct key
                    const storageKey = getStorageKey(courseType);
                    localStorage.setItem(storageKey, JSON.stringify(userData));
                }

                // Add course-specific fields
                if (courseType === 'degree' && userData.clusterScores) {
                    payload.clusterScores = userData.clusterScores;
                }
                if ((courseType === 'diploma' || courseType === 'certificate' || courseType === 'artisan') && userData.selectedCounties) {
                    payload.selectedCounties = userData.selectedCounties;
                }
                if ((courseType === 'certificate' || courseType === 'artisan') && userData.selectedFields) {
                    payload.selectedFields = userData.selectedFields;
                }

                console.log("📤 Sending payload to server:", JSON.stringify(payload, null, 2));

                fetch('/api/process', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(payload)
                })
                .then(response => {
                    console.log("Fetch response status:", response.status);
                    if (!response.ok) {
                        return response.text().then(text => {
                            throw new Error(`HTTP ${response.status}: ${text}`);
                        });
                    }
                    return response.json();
                })
                .then(data => {
                    console.log("📥 Server response:", JSON.stringify(data, null, 2));
                    if (data.success) {
                        localStorage.clear();
                        console.log("Cleared localStorage before storing new data.");
                        localStorage.setItem('serverResponse', JSON.stringify(data));
                        if (courseType === 'diploma') {
                            localStorage.setItem('eligibleUniversitytvet', JSON.stringify(data.universitytvet || []));
                            localStorage.setItem('eligibleColleges', JSON.stringify(data.colleges || []));
                        } else {
                            localStorage.setItem('eligibleCourses', JSON.stringify(data.courses || []));
                        }
                        localStorage.setItem('userEmail', email);
                        localStorage.setItem('kcseIndex', kcseIndex);
                        localStorage.setItem('paymentReference', response.reference);
                        localStorage.setItem('courseType', courseType);
                        console.log("Stored userEmail:", email);
                        console.log("Stored kcseIndex:", kcseIndex);
                        console.log("Stored paymentReference:", response.reference);
                        console.log("Stored courseType:", courseType);
                        console.log("✅ Data stored. Redirecting to results page...");
                        setTimeout(function() {
                            hideProcessingModal();
                            window.location.href = "results.html";
                        }, 1500);
                    } else {
                        console.log("Server returned success: false:", data);
                        hideProcessingModal();
                        alert("Processing error: " + (data.message || "Unknown error"));
                    }
                })
                .catch(error => {
                    console.error("Fetch error details:", error.message);
                    console.error("Error stack:", error.stack);
                    hideProcessingModal();
                    alert("Error: Unable to process your request. Please check your network connection and try again.");
                });
            }
        });

        console.log("🟢 Opening Paystack iframe...");
        handler.openIframe();
    }

    // Helper function to determine the correct storage key based on course type
    function getStorageKey(courseType) {
        switch (courseType) {
            case 'degree':
                return 'userData';
            case 'diploma':
                return 'diplomaData';
            case 'certificate':
                return 'certificateData';
            case 'artisan':
                return 'artisanData';
            case 'kmtc':
                return 'kmtcData';
            default:
                return 'userData'; // Fallback to userData for unknown course types
        }
    }

    // Define modal functions
    function showProcessingModal() {
        const modal = document.getElementById('processingModal');
        if (modal) {
            modal.style.display = 'flex';
            modal.style.justifyContent = 'center';
            modal.style.alignItems = 'center';
            modal.style.position = 'fixed';
            modal.style.top = '0';
            modal.style.left = '0';
            modal.style.width = '100%';
            modal.style.height = '100%';
            modal.style.backgroundColor = 'rgba(0,0,0,0.5)';
        } else {
            console.error("❌ Processing modal element not found.");
        }
    }

    function hideProcessingModal() {
        const modal = document.getElementById('processingModal');
        if (modal) {
            modal.style.display = 'none';
        } else {
            console.error("❌ Processing modal element not found.");
        }
    }
});