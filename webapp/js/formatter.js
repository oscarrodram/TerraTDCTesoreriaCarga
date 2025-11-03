sap.ui.define([], function () {
    "use strict";
    return {
        formatNumberWithCommas: function(value) {
            if (value === undefined || value === null || isNaN(value)) return "";
            return parseFloat(value).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
    };
});