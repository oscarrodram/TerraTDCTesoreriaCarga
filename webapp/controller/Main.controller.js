sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/core/Fragment",
    "sap/ui/unified/FileUploader",
    "sap/ui/core/format/NumberFormat",
    "sap/m/MessageBox",
    "sap/m/BusyDialog",
    "sap/m/Dialog",
    "sap/m/VBox",
    "sap/m/HBox",
    "sap/m/Text",
    "sap/m/Label",
    "sap/m/Button",
    "sap/m/Panel",
    "sap/m/StandardListItem",
    "sap/m/List",
    "sap/m/Token",
    "sap/ui/core/Item",
    "sap/ui/layout/form/SimpleForm",
    "ztdctesocarga/ztdctesocarga/js/formatter"
    
], (Controller, JSONModel, Fragment, FileUploader, NumberFormat, MessageBox, BusyDialog, Dialog, VBox, HBox, Text, Label, Button, Panel, StandardListItem, List, Token, Item, SimpleForm, formatter) => {
    "use strict";

    // Global variables

    var sServiceUrl = "";
    var oModel = "";

    return Controller.extend("ztdctesocarga.ztdctesocarga.controller.Main", {
        onInit: function () {
            var that = this;
            
            // Configurar el servicio OData
            sServiceUrl = "/sap/opu/odata/sap/ZGW_CARDS_SRV/";
            oModel = new sap.ui.model.odata.ODataModel(sServiceUrl, true);
            this.getView().setModel(oModel, "odata"); // ← Usar nombre específico

            // 1. Cargar datos del servicio OData
            this._loadCardsData();

            // 2. Modelo para el total
            var oTotalsModel = new JSONModel({ totalImporte: 0 });
            this.getView().setModel(oTotalsModel, "totals");

            // 3. Configurar modelos para filtros
            this._setupFilterModels();

            // Nota: _calcularTotalImporte() se llama automáticamente dentro del callback de _loadCardsData()
        },

        _setupFilterModels: function() {
            // Modelo para visibilidad de filtros
            var oVisibilityModel = new JSONModel({
                filtroNoTarjeta: true,
                filtroUsuario: true,
                filtroEstatus: true,
                filtroFechaCarga: true
            });
            this.getView().setModel(oVisibilityModel, "visibility");

            // Modelo para configuración de filtros
            var oFilterConfigModel = new JSONModel({
                availableFilters: [
                    { key: "filtroNoTarjeta", label: "Número de Tarjeta", visible: true },
                    { key: "filtroUsuario", label: "Usuario", visible: true },
                    { key: "filtroEstatus", label: "Estatus", visible: true },
                    { key: "filtroFechaCarga", label: "Fecha de Carga", visible: true }
                ]
            });
            this.getView().setModel(oFilterConfigModel, "filterConfig");

            // Modelo para selecciones múltiples
            var oMultiSelectModel = new JSONModel({
                multiInputNoTarjetar: [],
                multiInputUsuario: [],
                multiInputEstatus: []
            });
            this.getView().setModel(oMultiSelectModel, "multiSelect");
        },

        _loadCardsData: function() {
            var that = this;
            
            // Cargar datos del servicio OData
            oModel.read("/zcds_fi_cards?$format=json", {
                success: function(oData) {
                    // Mapear los datos del servicio a la estructura de la tabla
                    var aMappedItems = oData.results.map(function(oItem) {
                        return {
                            DOC_CONT_DEUDOR: oItem.DocUserComp || "",
                            NOMBRE: oItem.Name || "",
                            TARJETA: oItem.Cardnumber || "",
                            IMPORTE: parseFloat(oItem.TrnsAmount) || 0,
                            FECHA_CARGO: that._formatDate(oItem.DateUpComp) || "",
                            DESCRIPCION: oItem.TrnsConcept || "",
                            CLASIFICACION: oItem.TrnsClassfctn || "",
                            ESTATUS: oItem.StatusAct || ""
                        };
                    });
                    
                    // Guardar datos originales en modelo separado (para filtrado)
                    var oOriginalItemsModel = new JSONModel({ originalItems: aMappedItems });
                    that.getView().setModel(oOriginalItemsModel, "originalItems");
                    
                    // Crear modelo con los datos mapeados (inicialmente sin filtrar)
                    var oItemsModel = new JSONModel({ items: aMappedItems.slice() });
                    that.getView().setModel(oItemsModel, "items");
                    
                    // Crear modelo para el estado de filtros (caché)
                    var oFilterStateModel = new JSONModel({
                        isFiltered: false,
                        totalCount: aMappedItems.length,
                        filteredCount: aMappedItems.length
                    });
                    that.getView().setModel(oFilterStateModel, "filterState");
                    
                    // Recalcular el total
                    that._calcularTotalImporte();
                },
                error: function(oError) {
                    console.error("Error al cargar datos:", oError);
                    sap.m.MessageBox.error("Error al cargar los datos del servicio");
                }
            });
        },

        _formatDate: function(sDate) {
            if (!sDate) return "";
            
            try {
                // Si es una fecha en formato /Date(timestamp)/
                if (sDate.startsWith("/Date(") && sDate.endsWith(")/")) {
                    var sTimestamp = sDate.substring(6, sDate.length - 2);
                    var oDate = new Date(parseInt(sTimestamp));
                    return oDate.toISOString().split('T')[0]; // Formato YYYY-MM-DD
                }
                
                // Si ya es una fecha válida
                var oDate = new Date(sDate);
                if (!isNaN(oDate.getTime())) {
                    return oDate.toISOString().split('T')[0];
                }
                
                return sDate;
            } catch (oError) {
                console.warn("Error al formatear fecha:", sDate, oError);
                return sDate;
            }
        },

        _calcularTotalImporte: function () {
            var oItemsModel = this.getView().getModel("items");
            
            // Validar que el modelo exista antes de usarlo
            if (!oItemsModel) {
                console.warn("Modelo 'items' no disponible todavía");
                return;
            }
            
            var aItems = oItemsModel.getProperty("/items") || [];
            var totalImporte = aItems.reduce(function (acc, item) {
                return acc + (parseFloat(item.IMPORTE) || 0);
            }, 0);

            var oTotalsModel = this.getView().getModel("totals");
            if (oTotalsModel) {
                oTotalsModel.setProperty("/totalImporte", totalImporte);
            }
        },

        onUploadExcel: function (oEvent) {
            var that = this;
            sServiceUrl = "/sap/opu/odata/sap/ZGW_CARDS_SRV/";
            oModel = new sap.ui.model.odata.ODataModel(sServiceUrl, true);

            // Crear el diálogo de carga de archivos Excel
            var oDialogUploadExcel = new Dialog({
                title: "Carga de Archivo Excel",
                content: [
                    new sap.ui.layout.form.SimpleForm({
                        content: [
                            new sap.m.Label({
                                text: "Seleccionar archivo Excel:"
                            }),
                            /*
                            new sap.ui.unified.FileUploader({
                                id: this.createId("fileUploaderExcel"),
                                fileType: "xlsx,xls",
                                multiple: false,
                                useMultipart: false,
                                maximumFileSize: 10485760,
                                uploadOnChange: false,
                                change: [this.onFileChangeExcel, this]
                            }),
                            */
                            new sap.ui.unified.FileUploader({
                                id: this.createId("fileUploaderExcel"),
                                uploadUrl: sServiceUrl + "CardUploadFileMovesSet",
                                multiple: false,
                                useMultipart: false,
                                maximumFileSize: 1048576,
                                uploadOnChange: false,
                                change: [this.onFileChangeExcel, this]
                            }),
                            new sap.m.Label({
                                text: "Información:",
                                class: "sapUiTinyMarginTop"
                            }),
                            new sap.m.Text({
                                text: "Solo se permiten archivos de tipo Excel (.xlsx, .xls). El archivo se cargará al servicio CardUploadFileMovesSet.",
                                class: "sapUiTinyMarginTop"
                            })
                        ]
                    })
                ],
                beginButton: new sap.m.Button({
                    text: "Cargar",
                    type: "Emphasized",
                    enabled: false,
                    id: "btnUploadExcel",
                    press: [this.onStartUploadExcelFile, this]
                }),
                endButton: new sap.m.Button({
                    text: "Cerrar",
                    press: function () {
                        oDialogUploadExcel.close();
                    }
                }),
                afterClose: function () {
                    oDialogUploadExcel.destroy();
                }
            });

            // Abrir el diálogo
            oDialogUploadExcel.open();
        },

        //--//
        onFileChangeExcelFile: function (oEvent) {
            var oFileUploader = this.byId("fileUploaderExcel");
            // Para carga individual
            var oFile = oEvent.getParameter("files")[0];
            console.log(oFile);
            var titleCargaEvidencia = "¿Desea cargar la evidencia?"
            var that = this;

        },

        onStartUploadExcelFile: function (oEvent) {
            var that = this;
            var oFileUploader = this.byId("fileUploaderExcel");
            var token = oModel.getSecurityToken();
            var fileName = oFileUploader.getValue();
            var headerValue = "2110/001510004/" + fileName;
            
            console.log("Token:", token);
            console.log("FileName:", fileName);
            console.log("HeaderValue:", headerValue);

            // Configurar headers
            var headerParamToken = new sap.ui.unified.FileUploaderParameter({
                name: "x-csrf-token",
                value: token
            });

            var headerParamHeaderValue = new sap.ui.unified.FileUploaderParameter({
                name: "SLUG",
                value: headerValue
            });

            oFileUploader.addHeaderParameter(headerParamToken);
            oFileUploader.addHeaderParameter(headerParamHeaderValue);
            oFileUploader.setSendXHR(true);
            
            // Configurar eventos de upload
            oFileUploader.attachUploadComplete(function(oEvent) {
                that.handleUploadComplete(oEvent);
            });
            
            oFileUploader.attachUploadAborted(function(oEvent) {
                that.handleUploadAborted(oEvent);
            });
            
            oFileUploader.checkFileReadable().then(function () {
                oFileUploader.upload();
            }, function (error) {
                sap.m.MessageToast.show("Error en la lectura del archivo");
                console.error("Error al leer archivo:", error);
            });
        },

        handleUploadComplete: function(oEvent) {
            var that = this;
            var oFileUploader = this.byId("fileUploaderExcel");
            var sResponse = oEvent.getParameter("response");
            var sStatus = oEvent.getParameter("status");
            
            console.log("Upload Complete - Status:", sStatus);
            console.log("Upload Complete - Response:", sResponse);
            
            // Limpiar headers y parámetros
            oFileUploader.destroyHeaderParameters();
            oFileUploader.destroyParameters();
            oFileUploader.destroyXhrSettings();
            oFileUploader.clear();

            //sStatus = "success";
            console.log(sStatus);

            if (sStatus === "success" || sStatus === 201) {
                // Capturar el header Location del response
                var sLocation = this.getLocationFromResponse(oEvent);
                //sLocation = "http://vmsrvtrq.terrarregia.com:1443/sap/opu/odata/sap/ZGW_CARDS_SRV/CardUploadFileMovesSet(Fileid='2025102910280960',Filename='Edo%20Cuenta%20TC_Octubre%202025.xls')"
                //sLocation = "http://vmsrvtrq.terrarregia.com:1443/sap/opu/odata/sap/ZGW_CARDS_SRV/CardUploadFileMovesSet(Fileid='2025110218471417',Filename='Edo%20Cuenta%20TC_Octubre%202025.xls')"
                console.log("Location header:", sLocation);
                
                // Extraer Fileid y Filename del Location
                var oFileData = this.extractFileDataFromLocation(sLocation);
                console.log("File data extracted:", oFileData);
                
                // Ejecutar segundo servicio OData
                this.executeSecondODataService(oFileData, sResponse, sLocation);
            } else {
                // Mostrar mensaje de error específico
                sap.m.MessageBox.error("Ocurrió un error con la carga del estado de cuenta");
            }
        },

        handleUploadAborted: function(oEvent) {
            var oFileUploader = this.byId("fileUploaderExcel");
            
            console.log("Upload Aborted");
            
            // Limpiar headers y parámetros
            oFileUploader.destroyHeaderParameters();
            oFileUploader.destroyParameters();
            oFileUploader.destroyXhrSettings();
            oFileUploader.clear();
            
            // Mostrar mensaje de error específico
            sap.m.MessageBox.error("Ocurrió un error con la carga del estado de cuenta");
        },

        getLocationFromResponse: function(oEvent) {
            try {
                // Intentar obtener el header Location del response
                var oXHR = oEvent.getParameter("xhr");
                if (oXHR && oXHR.getResponseHeader) {
                    var sLocation = oXHR.getResponseHeader("Location");
                    console.log("Location header from XHR:", sLocation);
                    return sLocation;
                }
                
                // Fallback: buscar en el response si está disponible
                var sResponse = oEvent.getParameter("response");
                if (sResponse) {
                    // Si el response contiene información de Location
                    console.log("Response content:", sResponse);
                }
                
                return null;
            } catch (oError) {
                console.error("Error al obtener Location header:", oError);
                return null;
            }
        },

        extractFileDataFromLocation: function(sLocation) {
            try {
                if (!sLocation) {
                    console.warn("No Location header available");
                    return null;
                }
                
                console.log("Extracting data from Location:", sLocation);
                
                // Ejemplo de Location: 
                // http://vmsrvtrq.terrarregia.com:1443/sap/opu/odata/sap/ZGW_CARDS_SRV/CardUploadFileMovesSet(Fileid='2025102722105310',Filename='Edo%20Cuenta%20TC_Enero%202025.xlsx')
                
                // Buscar el patrón (Fileid='valor',Filename='valor')
                var sFileidPattern = /Fileid='([^']+)'/;
                var sFilenamePattern = /Filename='([^']+)'/;
                
                var sFileidMatch = sLocation.match(sFileidPattern);
                var sFilenameMatch = sLocation.match(sFilenamePattern);
                
                var sFileid = sFileidMatch ? sFileidMatch[1] : null;
                var sFilename = sFilenameMatch ? decodeURIComponent(sFilenameMatch[1]) : null;

                console.log("Extracted Fileid:", sFileid);
                console.log("Extracted Filename:", sFilename);
                
                return {
                    fileid: sFileid,
                    filename: sFilename
                };
                
            } catch (oError) {
                console.error("Error al extraer datos del Location:", oError);
                return null;
            }
        },

        executeSecondODataService: function(oFileData, sResponse, sLocation) {
            var that = this;
            
            if (!oFileData || !oFileData.fileid || !oFileData.filename) {
                console.error("No se pudieron extraer los datos necesarios del Location");
                // Mostrar popup con datos básicos
                this.showUploadResultWithLocation(sResponse, sLocation);
                return;
            }
            
            // Construir URL del segundo servicio
            var sSecondServiceUrl = "/CardFileMovesSet?" +
                "$filter=Fileid%20eq%20%27" + encodeURIComponent(oFileData.fileid) + "%27%20and%20" +
                "Zfile%20eq%20%27" + encodeURIComponent(oFileData.filename) + "%27" +
                "&$format=json";
            
            console.log("Second service URL:", sSecondServiceUrl);
            
            // Mostrar indicador de carga
            sap.m.MessageToast.show("Consultando información del archivo...");
            
            // Ejecutar la consulta al segundo servicio
            oModel.read(sSecondServiceUrl, {
                success: function(oData) {
                    console.log("Second service response:", oData);
                    that.showUploadResultWithSecondService(oData, sResponse, sLocation, oFileData);
                },
                error: function(oError) {
                    console.error("Error en segundo servicio:", oError);
                    sap.m.MessageToast.show("Error al consultar información del archivo");
                    // Mostrar popup con datos básicos
                    that.showUploadResultWithLocation(sResponse, sLocation);
                }
            });
        },

        showUploadResultWithSecondService: function(oSecondServiceData, sResponse, sLocation, oFileData) {
            var that = this;
            var sFileId = "";
            var sFileName = "";
            
            try {
                // Intentar parsear la respuesta como XML
                var oParser = new DOMParser();
                var oXmlDoc = oParser.parseFromString(sResponse, "text/xml");
                
                // Buscar los elementos Fileid y Filename
                var oFileIdElement = oXmlDoc.getElementsByTagName("Fileid")[0];
                var oFileNameElement = oXmlDoc.getElementsByTagName("Filename")[0];
                
                if (oFileIdElement) {
                    sFileId = oFileIdElement.textContent || oFileIdElement.innerText || "";
                }
                
                if (oFileNameElement) {
                    sFileName = oFileNameElement.textContent || oFileNameElement.innerText || "";
                }
            } catch (oError) {
                console.warn("No se pudo parsear la respuesta XML:", oError);
                sFileId = oFileData.fileid || "No disponible";
                sFileName = oFileData.filename || "No disponible";
            }
            
            // Procesar datos del segundo servicio
            var aResults = oSecondServiceData.results || [];
            
            // Crear contenido del popup
            var aContent = [
                new VBox({
                    items: [
                        new Text({
                            text: "Archivo cargado exitosamente",
                            class: "sapUiMediumMarginBottom"
                        })
                    ]
                })
            ];
            
            // Panel de información básica del archivo
            aContent.push(new Panel({
                headerText: "Información del Archivo",
                content: [
                    new VBox({
                        items: [
                            new HBox({
                                items: [
                                    new Label({ text: "File ID:", width: "120px" }),
                                    new Text({ text: sFileId, class: "sapUiTinyMarginBegin" })
                                ],
                                class: "sapUiSmallMarginBottom"
                            }),
                            new HBox({
                                items: [
                                    new Label({ text: "Nombre:", width: "120px" }),
                                    new Text({ text: sFileName, class: "sapUiTinyMarginBegin" })
                                ],
                                class: "sapUiSmallMarginBottom"
                            }),
                            sLocation ? new HBox({
                                items: [
                                    new Label({ text: "Location:", width: "120px" }),
                                    new Text({ text: sLocation, class: "sapUiTinyMarginBegin" })
                                ],
                                class: "sapUiSmallMarginBottom"
                            }) : null
                        ].filter(function(item) { return item !== null; }),
                        class: "sapUiSmallMargin"
                    })
                ]
            }));
            
            // Panel de información del segundo servicio - Mostrar todos los elementos
            if (aResults.length > 0) {
                aContent.push(new Panel({
                    headerText: "Estado del Procesamiento (" + aResults.length + " elemento" + (aResults.length > 1 ? "s" : "") + ")",
                    content: [
                        new VBox({
                            items: aResults.map(function(oResult, iIndex) {
                                return that.createResultItemPanel(oResult, iIndex + 1);
                            }),
                            class: "sapUiSmallMargin"
                        })
                    ]
                }));
            } else {
                aContent.push(new Panel({
                    headerText: "Estado del Procesamiento",
                    content: [
                        new VBox({
                            items: [
                                new Text({
                                    text: "No se encontró información de procesamiento",
                                    class: "sapUiSmallMargin"
                                })
                            ]
                        })
                    ]
                }));
            }
            
            // Crear popup con toda la información
            var oDialog = new Dialog({
                title: "Resultado de la Carga",
                contentWidth: "700px",
                contentHeight: "600px",
                content: aContent,
                beginButton: new Button({
                    text: "Aceptar",
                    type: "Emphasized",
                    press: function () {
                        oDialog.close();
                    }
                }),
                afterClose: function () {
                    oDialog.destroy();
                }
            });
            
            oDialog.open();
        },

        createResultItemPanel: function(oResult, iIndex) {
            var that = this;
            
            // Crear el contenido del elemento individual
            var aItemContent = [
                new HBox({
                    items: [
                        new Label({ text: "Partner:", width: "120px" }),
                        new Text({ text: oResult.Partner || "N/A", class: "sapUiTinyMarginBegin" })
                    ],
                    class: "sapUiSmallMarginBottom"
                }),
                new HBox({
                    items: [
                        new Label({ text: "Tarjeta:", width: "120px" }),
                        new Text({ text: oResult.Cardnumber || "N/A", class: "sapUiTinyMarginBegin" })
                    ],
                    class: "sapUiSmallMarginBottom"
                }),
                new HBox({
                    items: [
                        new Label({ text: "Código:", width: "120px" }),
                        new Text({ 
                            text: oResult.Code || "N/A", 
                            class: "sapUiTinyMarginBegin",
                            state: this.getCodeState(oResult.Code)
                        })
                    ],
                    class: "sapUiSmallMarginBottom"
                }),
                new HBox({
                    items: [
                        new Label({ text: "Tipo:", width: "120px" }),
                        new Text({ text: oResult.Type || "N/A", class: "sapUiTinyMarginBegin" })
                    ],
                    class: "sapUiSmallMarginBottom"
                }),
                new HBox({
                    items: [
                        new Label({ text: "Mensaje:", width: "120px" }),
                        new Text({ 
                            text: oResult.Message || "N/A", 
                            class: "sapUiTinyMarginBegin",
                            state: this.getMessageState(oResult.Message)
                        })
                    ],
                    class: "sapUiSmallMarginBottom"
                })
            ];
            
            // Agregar información del documento financiero si está disponible
            if (oResult.ResultFiDoc) {
                var oFiDoc = oResult.ResultFiDoc;
                aItemContent.push(
                    new Label({
                        text: "Documento Financiero:",
                        class: "sapUiSmallMarginTop sapUiSmallMarginBottom"
                    }),
                    new HBox({
                        items: [
                            new Label({ text: "Sociedad:", width: "120px" }),
                            new Text({ text: oFiDoc.Bukrs || "N/A", class: "sapUiTinyMarginBegin" })
                        ],
                        class: "sapUiSmallMarginBottom"
                    }),
                    new HBox({
                        items: [
                            new Label({ text: "Ejercicio:", width: "120px" }),
                            new Text({ text: oFiDoc.Gjahr || "N/A", class: "sapUiTinyMarginBegin" })
                        ],
                        class: "sapUiSmallMarginBottom"
                    }),
                    new HBox({
                        items: [
                            new Label({ text: "Número Doc:", width: "120px" }),
                            new Text({ text: oFiDoc.Belnr || "N/A", class: "sapUiTinyMarginBegin" })
                        ],
                        class: "sapUiSmallMarginBottom"
                    })
                );
            }
            
            // Crear el panel individual para cada elemento
            return new Panel({
                headerText: "Elemento " + iIndex,
                expandable: true,
                expanded: iIndex === 1, // Expandir solo el primer elemento por defecto
                content: [
                    new VBox({
                        items: aItemContent,
                        class: "sapUiSmallMargin"
                    })
                ]
            });
        },

        getCodeState: function(sCode) {
            // Determinar el estado visual basado en el código
            if (sCode === 8) return "Error";
            if (sCode === 0) return "Success";
            return "None";
        },

        getMessageState: function(sMessage) {
            // Determinar el estado visual basado en el mensaje
            if (sMessage && sMessage.startsWith("ERR-")) return "Error";
            if (sMessage && sMessage.startsWith("SUCCESS")) return "Success";
            return "None";
        },

        showUploadResultWithLocation: function(sResponse, sLocation) {
            var sFileId = "";
            var sFileName = "";
            
            try {
                // Intentar parsear la respuesta como XML
                var oParser = new DOMParser();
                var oXmlDoc = oParser.parseFromString(sResponse, "text/xml");
                
                // Buscar los elementos Fileid y Filename
                var oFileIdElement = oXmlDoc.getElementsByTagName("Fileid")[0];
                var oFileNameElement = oXmlDoc.getElementsByTagName("Filename")[0];
                
                if (oFileIdElement) {
                    sFileId = oFileIdElement.textContent || oFileIdElement.innerText || "";
                }
                
                if (oFileNameElement) {
                    sFileName = oFileNameElement.textContent || oFileNameElement.innerText || "";
                }
            } catch (oError) {
                console.warn("No se pudo parsear la respuesta XML:", oError);
                // Si no se puede parsear como XML, mostrar la respuesta completa
                sFileId = "No disponible";
                sFileName = sResponse || "No disponible";
            }
            
            // Crear popup con los resultados incluyendo Location
            var oDialog = new Dialog({
                title: "Resultado de la Carga",
                content: [
                    new VBox({
                        items: [
                            new Text({
                                text: "Archivo cargado exitosamente"
                            }),
                            new Label({
                                text: "File ID:",
                                class: "sapUiTinyMarginTop"
                            }),
                            new Text({
                                text: sFileId,
                                class: "sapUiTinyMarginBegin"
                            }),
                            new Label({
                                text: "Nombre del archivo:",
                                class: "sapUiTinyMarginTop"
                            }),
                            new Text({
                                text: sFileName,
                                class: "sapUiTinyMarginBegin"
                            }),
                            sLocation ? new Label({
                                text: "Location:",
                                class: "sapUiTinyMarginTop"
                            }) : null,
                            sLocation ? new Text({
                                text: sLocation,
                                class: "sapUiTinyMarginBegin"
                            }) : null
                        ].filter(function(item) { return item !== null; }) // Filtrar elementos null
                    })
                ],
                beginButton: new Button({
                    text: "Aceptar",
                    press: function () {
                        oDialog.close();
                    }
                }),
                afterClose: function () {
                    oDialog.destroy();
                }
            });
            
            oDialog.open();
        },
        //--//

        onFileChangeExcel: function (oEvent) {
            var oFileUploader = oEvent.getSource();
            var aFiles = oEvent.getParameter("files");
            console.log(aFiles);

            if (aFiles && aFiles.length > 0) {
                var oFile = aFiles[0];

                // Validar que sea un archivo Excel
                var sFileName = oFile.name.toLowerCase();
                var bIsExcel = sFileName.endsWith('.xlsx') || sFileName.endsWith('.xls');

                if (!bIsExcel) {
                    sap.m.MessageBox.error("Solo se permiten archivos de tipo Excel (.xlsx, .xls)");
                    oFileUploader.clear();
                    return;
                }

                // Almacenar el archivo seleccionado
                this._oSelectedFile = oFile;

                // Habilitar el botón de carga en el diálogo
                var oBtnUpload = sap.ui.getCore().byId("btnUploadExcel");
                if (oBtnUpload) {
                    oBtnUpload.setEnabled(true);
                }

                sap.m.MessageToast.show("Archivo seleccionado: " + oFile.name);
            }
        },

        onStartUploadExcel: function (oEvent) {
            var that = this;

            if (!this._oSelectedFile) {
                sap.m.MessageBox.error("No hay archivo seleccionado");
                return;
            }

            var oFile = this._oSelectedFile;

            // Mostrar diálogo de carga
            if (!this._oBusyDialog) {
                this._oBusyDialog = new BusyDialog({
                    text: "Cargando archivo Excel..."
                });
            }
            this._oBusyDialog.open();

            // Configurar headers
            var sFileName = oFile.name;
            var oHeaders = {
                "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "slug": "2110/001510004/" + sFileName
            };

            // Realizar la carga del archivo usando AJAX directamente
            $.ajax({
                url: "/sap/opu/odata/sap/ZGW_CARDS_SRV/CardUploadFileMovesSet",
                type: "POST",
                data: oFile,
                headers: oHeaders,
                processData: false,
                success: function (sResponse) {
                    that._oBusyDialog.close();
                    that._showUploadResult(sResponse);
                    that._cleanupUpload();
                },
                error: function (jqXHR, textStatus, errorThrown) {
                    that._oBusyDialog.close();
                    sap.m.MessageBox.error("Error al cargar el archivo: " + errorThrown);
                    console.error("Error en la carga:", textStatus, errorThrown);
                    that._cleanupUpload();
                }
            });
        },

        onCancelUpload: function (oEvent) {
            this._cleanupUpload();
        },

        _cleanupUpload: function () {
            // Limpiar el archivo seleccionado
            this._oSelectedFile = null;

            // Limpiar el FileUploader
            var oFileUploader = sap.ui.getCore().byId("fileUploaderExcel");
            if (oFileUploader) {
                oFileUploader.clear();
            }

            // Deshabilitar el botón de carga
            var oBtnUpload = sap.ui.getCore().byId("btnUploadExcel");
            if (oBtnUpload) {
                oBtnUpload.setEnabled(false);
            }
        },


        _showUploadResult: function (sResponse) {
            var sFileId = "";
            var sFileName = "";

            try {
                // Intentar parsear la respuesta como XML
                var oParser = new DOMParser();
                var oXmlDoc = oParser.parseFromString(sResponse, "text/xml");

                // Buscar los elementos Fileid y Filename
                var oFileIdElement = oXmlDoc.getElementsByTagName("Fileid")[0];
                var oFileNameElement = oXmlDoc.getElementsByTagName("Filename")[0];

                if (oFileIdElement) {
                    sFileId = oFileIdElement.textContent || oFileIdElement.innerText || "";
                }

                if (oFileNameElement) {
                    sFileName = oFileNameElement.textContent || oFileNameElement.innerText || "";
                }
            } catch (oError) {
                console.warn("No se pudo parsear la respuesta XML:", oError);
                // Si no se puede parsear como XML, mostrar la respuesta completa
                sFileId = "No disponible";
                sFileName = sResponse || "No disponible";
            }

            // Crear popup con los resultados
            var oDialog = new Dialog({
                title: "Resultado de la Carga",
                content: [
                    new VBox({
                        items: [
                            new Text({
                                text: "Archivo cargado exitosamente"
                            }),
                            new Label({
                                text: "File ID:",
                                class: "sapUiTinyMarginTop"
                            }),
                            new Text({
                                text: sFileId,
                                class: "sapUiTinyMarginBegin"
                            }),
                            new Label({
                                text: "Nombre del archivo:",
                                class: "sapUiTinyMarginTop"
                            }),
                            new Text({
                                text: sFileName,
                                class: "sapUiTinyMarginBegin"
                            })
                        ]
                    })
                ],
                beginButton: new Button({
                    text: "Aceptar",
                    press: function () {
                        oDialog.close();
                    }
                }),
                afterClose: function () {
                    oDialog.destroy();
                }
            });

            oDialog.open();
        },

        // Si agregas un filtro o buscas, llama _calcularTotalImporte después de actualizar los items
        onSearchEstadoCuenta: function () {
            var that = this;
            
            // Obtener datos originales
            var oOriginalItemsModel = this.getView().getModel("originalItems");
            if (!oOriginalItemsModel) {
                sap.m.MessageToast.show("No hay datos disponibles para filtrar");
                return;
            }
            
            var aOriginalItems = oOriginalItemsModel.getProperty("/originalItems") || [];
            
            // Obtener valores de los filtros
            var oMultiInputNoTarjeta = this.getView().byId("multiInputNoTarjeta");
            var oMultiInputUsuario = this.getView().byId("multiInputUsuario");
            var oMultiInputEstatus = this.getView().byId("multiInputEstatus");
            var oDateRange = this.getView().byId("dateRangeFechaCarga");
            
            // Obtener tokens de los MultiInput
            var aTokensTarjeta = oMultiInputNoTarjeta ? oMultiInputNoTarjeta.getTokens() : [];
            var aTokensUsuario = oMultiInputUsuario ? oMultiInputUsuario.getTokens() : [];
            var aTokensEstatus = oMultiInputEstatus ? oMultiInputEstatus.getTokens() : [];
            
            // Extraer valores de los tokens
            var aValoresTarjeta = aTokensTarjeta.map(function(oToken) {
                return oToken.getText().toLowerCase();
            });
            
            var aValoresUsuario = aTokensUsuario.map(function(oToken) {
                return oToken.getText().toLowerCase();
            });
            
            var aValoresEstatus = aTokensEstatus.map(function(oToken) {
                return oToken.getText().toLowerCase();
            });
            
            // Obtener rango de fechas
            var oFechaInicio = oDateRange ? oDateRange.getDateValue() : null;
            var oFechaFin = oDateRange ? oDateRange.getSecondDateValue() : null;
            
            // Aplicar filtros
            var aFilteredItems = this._applyFilters(aOriginalItems, {
                tarjetas: aValoresTarjeta,
                usuarios: aValoresUsuario,
                estatus: aValoresEstatus,
                fechaInicio: oFechaInicio,
                fechaFin: oFechaFin
            });
            
            // Actualizar el modelo con los datos filtrados
            var oItemsModel = this.getView().getModel("items");
            if (oItemsModel) {
                oItemsModel.setProperty("/items", aFilteredItems);
            } else {
                oItemsModel = new JSONModel({ items: aFilteredItems });
                this.getView().setModel(oItemsModel, "items");
            }
            
            // Actualizar estado de filtros (caché)
            var oFilterStateModel = this.getView().getModel("filterState");
            if (oFilterStateModel) {
                var iOriginalCount = aOriginalItems.length;
                oFilterStateModel.setProperty("/filteredCount", aFilteredItems.length);
                oFilterStateModel.setProperty("/isFiltered", aFilteredItems.length !== iOriginalCount);
            }
            
            // Recalcular el total
            this._calcularTotalImporte();
            
            // Mostrar mensaje informativo
            var sMessage = "Búsqueda completada. Se encontraron " + aFilteredItems.length + " de " + aOriginalItems.length + " registros.";
            sap.m.MessageToast.show(sMessage);
        },

        /**
         * Aplica todos los filtros sobre los datos originales
         * @param {Array} aOriginalItems - Array con todos los datos originales
         * @param {Object} oFilters - Objeto con los valores de los filtros
         * @returns {Array} Array con los datos filtrados
         */
        _applyFilters: function(aOriginalItems, oFilters) {
            var aFilteredItems = aOriginalItems.slice(); // Copia del array original
            
            // Filtrar por número de tarjeta (multiples valores)
            if (oFilters.tarjetas && oFilters.tarjetas.length > 0) {
                aFilteredItems = aFilteredItems.filter(function(oItem) {
                    var sTarjeta = (oItem.TARJETA || "").toLowerCase();
                    return oFilters.tarjetas.some(function(sFilterValue) {
                        return sTarjeta.includes(sFilterValue) || sFilterValue.includes(sTarjeta);
                    });
                });
            }
            
            // Filtrar por usuario (multiples valores)
            if (oFilters.usuarios && oFilters.usuarios.length > 0) {
                aFilteredItems = aFilteredItems.filter(function(oItem) {
                    var sNombre = (oItem.NOMBRE || "").toLowerCase();
                    return oFilters.usuarios.some(function(sFilterValue) {
                        return sNombre.includes(sFilterValue) || sFilterValue.includes(sNombre);
                    });
                });
            }
            
            // Filtrar por estatus (multiples valores)
            if (oFilters.estatus && oFilters.estatus.length > 0) {
                aFilteredItems = aFilteredItems.filter(function(oItem) {
                    var sEstatus = (oItem.ESTATUS || "").toLowerCase();
                    return oFilters.estatus.some(function(sFilterValue) {
                        return sEstatus === sFilterValue;
                    });
                });
            }
            
            // Filtrar por rango de fechas
            if (oFilters.fechaInicio && oFilters.fechaFin) {
                aFilteredItems = aFilteredItems.filter(function(oItem) {
                    if (!oItem.FECHA_CARGO) {
                        return false; // Excluir items sin fecha
                    }
                    
                    try {
                        var oItemDate = new Date(oItem.FECHA_CARGO);
                        var oInicio = new Date(oFilters.fechaInicio);
                        var oFin = new Date(oFilters.fechaFin);
                        
                        // Ajustar las fechas para comparación completa
                        oInicio.setHours(0, 0, 0, 0);
                        oFin.setHours(23, 59, 59, 999);
                        oItemDate.setHours(0, 0, 0, 0);
                        
                        return oItemDate >= oInicio && oItemDate <= oFin;
                    } catch (oError) {
                        console.warn("Error al comparar fecha:", oItem.FECHA_CARGO, oError);
                        return false;
                    }
                });
            }
            
            return aFilteredItems;
        },

        /**
         * Limpia todos los filtros y restaura los datos originales
         */
        onClearFilters: function() {
            // Limpiar controles de filtros
            var oMultiInputNoTarjeta = this.getView().byId("multiInputNoTarjeta");
            var oMultiInputUsuario = this.getView().byId("multiInputUsuario");
            var oMultiInputEstatus = this.getView().byId("multiInputEstatus");
            var oDateRange = this.getView().byId("dateRangeFechaCarga");
            
            if (oMultiInputNoTarjeta) {
                oMultiInputNoTarjeta.removeAllTokens();
            }
            
            if (oMultiInputUsuario) {
                oMultiInputUsuario.removeAllTokens();
            }
            
            if (oMultiInputEstatus) {
                oMultiInputEstatus.removeAllTokens();
            }
            
            if (oDateRange) {
                oDateRange.setValue(null);
            }
            
            // Limpiar tokens del modelo multiSelect
            var oMultiSelectModel = this.getView().getModel("multiSelect");
            if (oMultiSelectModel) {
                oMultiSelectModel.setProperty("/multiInputNoTarjetar", []);
                oMultiSelectModel.setProperty("/multiInputUsuario", []);
                oMultiSelectModel.setProperty("/multiInputEstatus", []);
            }
            
            // Restaurar datos originales
            var oOriginalItemsModel = this.getView().getModel("originalItems");
            var oItemsModel = this.getView().getModel("items");
            
            if (oOriginalItemsModel && oItemsModel) {
                var aOriginalItems = oOriginalItemsModel.getProperty("/originalItems") || [];
                oItemsModel.setProperty("/items", aOriginalItems.slice());
                
                // Actualizar estado de filtros (caché)
                var oFilterStateModel = this.getView().getModel("filterState");
                if (oFilterStateModel) {
                    var iOriginalCount = aOriginalItems.length;
                    oFilterStateModel.setProperty("/filteredCount", iOriginalCount);
                    oFilterStateModel.setProperty("/isFiltered", false);
                }
                
                // Recalcular el total
                this._calcularTotalImporte();
                
                sap.m.MessageToast.show("Filtros limpiados. Mostrando todos los registros.");
            }
        },

        /**
         * Maneja la solicitud de ayuda de valores para los MultiInput
         */
        onValueHelpRequest: function(oEvent) {
            var oSource = oEvent.getSource();
            var sSourceId = oSource.getId();
            
            // Obtener datos originales para las sugerencias
            var oOriginalItemsModel = this.getView().getModel("originalItems");
            if (!oOriginalItemsModel) {
                sap.m.MessageToast.show("No hay datos disponibles");
                return;
            }
            
            var aOriginalItems = oOriginalItemsModel.getProperty("/originalItems") || [];
            
            // Determinar qué tipo de ayuda mostrar
            if (sSourceId.includes("NoTarjeta")) {
                this.showTarjetaValueHelp(oSource, aOriginalItems);
            } else if (sSourceId.includes("Usuario")) {
                this.showUsuarioValueHelp(oSource, aOriginalItems);
            } else if (sSourceId.includes("Estatus")) {
                this.showEstatusValueHelp(oSource, aOriginalItems);
            }
        },

        /**
         * Muestra la ayuda de valores para tarjetas
         */
        showTarjetaValueHelp: function(oMultiInput, aOriginalItems) {
            // Obtener valores únicos de tarjetas
            var aUniqueTarjetas = [];
            var aTarjetas = aOriginalItems.map(function(item) {
                return item.TARJETA;
            }).filter(function(tarjeta) {
                return tarjeta && tarjeta.trim() !== "";
            });
            
            // Eliminar duplicados
            aUniqueTarjetas = aTarjetas.filter(function(tarjeta, index) {
                return aTarjetas.indexOf(tarjeta) === index;
            });
            
            this.showValueHelpDialog("Seleccionar Tarjetas", aUniqueTarjetas, oMultiInput);
        },

        /**
         * Muestra la ayuda de valores para usuarios
         */
        showUsuarioValueHelp: function(oMultiInput, aOriginalItems) {
            // Obtener valores únicos de usuarios
            var aUniqueUsuarios = [];
            var aUsuarios = aOriginalItems.map(function(item) {
                return item.NOMBRE;
            }).filter(function(usuario) {
                return usuario && usuario.trim() !== "";
            });
            
            // Eliminar duplicados
            aUniqueUsuarios = aUsuarios.filter(function(usuario, index) {
                return aUsuarios.indexOf(usuario) === index;
            });
            
            this.showValueHelpDialog("Seleccionar Usuarios", aUniqueUsuarios, oMultiInput);
        },

        /**
         * Muestra la ayuda de valores para estatus
         */
        showEstatusValueHelp: function(oMultiInput, aOriginalItems) {
            // Obtener valores únicos de estatus
            var aUniqueEstatus = [];
            var aEstatus = aOriginalItems.map(function(item) {
                return item.ESTATUS;
            }).filter(function(estatus) {
                return estatus && estatus.trim() !== "";
            });
            
            // Eliminar duplicados
            aUniqueEstatus = aEstatus.filter(function(estatus, index) {
                return aEstatus.indexOf(estatus) === index;
            });
            
            this.showValueHelpDialog("Seleccionar Estatus", aUniqueEstatus, oMultiInput);
        },

        /**
         * Muestra el diálogo de ayuda de valores
         */
        showValueHelpDialog: function(sTitle, aItems, oMultiInput) {
            var that = this;
            
            // Obtener valores actualmente seleccionados
            var aCurrentTokens = oMultiInput.getTokens();
            var aCurrentValues = aCurrentTokens.map(function(token) {
                return token.getText();
            });
            
            // Crear items para el diálogo
            var aListItems = aItems.map(function(sItem) {
                return new StandardListItem({
                    title: sItem,
                    key: sItem
                });
            });
            
            // Crear el List con items
            var oList = new List({
                mode: "MultiSelect",
                items: aListItems
            });
            
            var oDialog = new Dialog({
                title: sTitle,
                contentWidth: "400px",
                contentHeight: "400px",
                content: [oList],
                beginButton: new Button({
                    text: "Aplicar",
                    type: "Emphasized",
                    press: function() {
                        // Obtener selección final
                        var aSelectedItems = oList.getSelectedItems();
                        var aSelectedValues = aSelectedItems.map(function(item) {
                            return item.getTitle();
                        });
                        
                        // Actualizar tokens del MultiInput
                        that.updateMultiInputTokens(oMultiInput, aSelectedValues);
                        oDialog.close();
                    }
                }),
                endButton: new Button({
                    text: "Cancelar",
                    press: function() {
                        oDialog.close();
                    }
                }),
                afterClose: function() {
                    oDialog.destroy();
                }
            });
            
            // Preseleccionar items que ya están seleccionados
            setTimeout(function() {
                var aListItemsDialog = oList.getItems();
                for (var i = 0; i < aListItemsDialog.length; i++) {
                    var oListItem = aListItemsDialog[i];
                    var sItemTitle = oListItem.getTitle();
                    if (aCurrentValues.indexOf(sItemTitle) !== -1) {
                        oList.setSelectedItem(oListItem, true);
                    }
                }
            }, 100);
            
            oDialog.open();
        },

        /**
         * Actualiza los tokens de un MultiInput
         */
        updateMultiInputTokens: function(oMultiInput, aValues) {
            var oMultiSelectModel = this.getView().getModel("multiSelect");
            var sMultiInputId = oMultiInput.getId();
            
            // Limpiar tokens existentes
            oMultiInput.removeAllTokens();
            
            // Agregar nuevos tokens
            for (var i = 0; i < aValues.length; i++) {
                var oToken = new Token({
                    text: aValues[i],
                    key: aValues[i]
                });
                oMultiInput.addToken(oToken);
            }
            
            // Actualizar el modelo multiSelect
            if (oMultiSelectModel) {
                if (sMultiInputId.includes("NoTarjeta")) {
                    oMultiSelectModel.setProperty("/multiInputNoTarjetar", aValues);
                } else if (sMultiInputId.includes("Usuario")) {
                    oMultiSelectModel.setProperty("/multiInputUsuario", aValues);
                } else if (sMultiInputId.includes("Estatus")) {
                    oMultiSelectModel.setProperty("/multiInputEstatus", aValues);
                }
            }
        },

        /**
         * Maneja las sugerencias para los MultiInput
         */
        onSuggestFilters: function(oEvent) {
            var oSource = oEvent.getSource();
            var sQuery = oEvent.getParameter("suggestValue") || "";
            var sSourceId = oSource.getId();
            
            // Obtener datos originales
            var oOriginalItemsModel = this.getView().getModel("originalItems");
            if (!oOriginalItemsModel) {
                return;
            }
            
            var aOriginalItems = oOriginalItemsModel.getProperty("/originalItems") || [];
            var aSuggestions = [];
            
            if (sSourceId.includes("NoTarjeta")) {
                aSuggestions = this.getTarjetaSuggestions(sQuery, aOriginalItems);
            } else if (sSourceId.includes("Usuario")) {
                aSuggestions = this.getUsuarioSuggestions(sQuery, aOriginalItems);
            } else if (sSourceId.includes("Estatus")) {
                aSuggestions = this.getEstatusSuggestions(sQuery, aOriginalItems);
            }
            
            oSource.suggestItems(aSuggestions);
        },

        /**
         * Obtiene sugerencias de tarjetas
         */
        getTarjetaSuggestions: function(sQuery, aOriginalItems) {
            var sQueryLower = sQuery.toLowerCase();
            var aUniqueTarjetas = [];
            var aTarjetas = aOriginalItems.map(function(item) {
                return item.TARJETA;
            }).filter(function(tarjeta) {
                return tarjeta && tarjeta.toLowerCase().includes(sQueryLower);
            });
            
            // Eliminar duplicados
            aUniqueTarjetas = aTarjetas.filter(function(tarjeta, index) {
                return aTarjetas.indexOf(tarjeta) === index;
            });
            
            return aUniqueTarjetas.map(function(tarjeta) {
                return new Item({
                    text: tarjeta,
                    key: tarjeta
                });
            });
        },

        /**
         * Obtiene sugerencias de usuarios
         */
        getUsuarioSuggestions: function(sQuery, aOriginalItems) {
            var sQueryLower = sQuery.toLowerCase();
            var aUniqueUsuarios = [];
            var aUsuarios = aOriginalItems.map(function(item) {
                return item.NOMBRE;
            }).filter(function(usuario) {
                return usuario && usuario.toLowerCase().includes(sQueryLower);
            });
            
            // Eliminar duplicados
            aUniqueUsuarios = aUsuarios.filter(function(usuario, index) {
                return aUsuarios.indexOf(usuario) === index;
            });
            
            return aUniqueUsuarios.map(function(usuario) {
                return new Item({
                    text: usuario,
                    key: usuario
                });
            });
        },

        /**
         * Obtiene sugerencias de estatus
         */
        getEstatusSuggestions: function(sQuery, aOriginalItems) {
            var sQueryLower = sQuery.toLowerCase();
            var aUniqueEstatus = [];
            var aEstatus = aOriginalItems.map(function(item) {
                return item.ESTATUS;
            }).filter(function(estatus) {
                return estatus && estatus.toLowerCase().includes(sQueryLower);
            });
            
            // Eliminar duplicados
            aUniqueEstatus = aEstatus.filter(function(estatus, index) {
                return aEstatus.indexOf(estatus) === index;
            });
            
            return aUniqueEstatus.map(function(estatus) {
                return new Item({
                    text: estatus,
                    key: estatus
                });
            });
        },

        /**
         * Maneja la actualización de tokens en MultiInput
         */
        onTokenUpdate: function(oEvent) {
            var oSource = oEvent.getSource();
            var sType = oEvent.getParameter("type");
            
            // Actualizar el modelo cuando se elimina un token
            if (sType === "removed") {
                var oMultiSelectModel = this.getView().getModel("multiSelect");
                var sMultiInputId = oSource.getId();
                
                if (oMultiSelectModel) {
                    setTimeout(function() {
                        var aCurrentTokens = oSource.getTokens();
                        var aCurrentValues = aCurrentTokens.map(function(token) {
                            return token.getText();
                        });
                        
                        if (sMultiInputId.includes("NoTarjeta")) {
                            oMultiSelectModel.setProperty("/multiInputNoTarjetar", aCurrentValues);
                        } else if (sMultiInputId.includes("Usuario")) {
                            oMultiSelectModel.setProperty("/multiInputUsuario", aCurrentValues);
                        } else if (sMultiInputId.includes("Estatus")) {
                            oMultiSelectModel.setProperty("/multiInputEstatus", aCurrentValues);
                        }
                    }, 50);
                }
            }
        },

        _formatDateForOData: function(oDate) {
            if (!oDate) return "";
            
            // Formatear fecha para OData (YYYY-MM-DDTHH:mm:ss)
            var sYear = oDate.getFullYear();
            var sMonth = String(oDate.getMonth() + 1).padStart(2, '0');
            var sDay = String(oDate.getDate()).padStart(2, '0');
            
            return sYear + "-" + sMonth + "-" + sDay + "T00:00:00";
        },

        /**
         * Abre el diálogo para adaptar la configuración de filtros
         */
        onAdaptarFiltros: function() {
            this.showFilterConfigDialog();
        },

        /**
         * Muestra el diálogo de configuración de filtros
         */
        showFilterConfigDialog: function() {
            var that = this;
            var oFilterConfigModel = this.getView().getModel("filterConfig");
            var oData = oFilterConfigModel.getData();
            
            // Crear checkboxes para cada filtro
            var aCheckBoxes = oData.availableFilters.map(function(filter) {
                var oCheckBox = new sap.m.CheckBox({
                    text: filter.label,
                    selected: filter.visible
                });
                
                // Agregar la clave como propiedad personalizada
                oCheckBox.data("filterKey", filter.key);
                
                // Agregar evento de selección
                oCheckBox.attachSelect(function(oEvent) {
                    var oCheckBox = oEvent.getSource();
                    var sKey = oCheckBox.data("filterKey");
                    var bSelected = oCheckBox.getSelected();
                    
                    // Actualizar el estado en la configuración
                    var aFilters = oData.availableFilters;
                    for (var i = 0; i < aFilters.length; i++) {
                        if (aFilters[i].key === sKey) {
                            aFilters[i].visible = bSelected;
                            break;
                        }
                    }
                });
                
                return oCheckBox;
            });
            
            var oDialog = new sap.m.Dialog({
                title: "Configurar Visibilidad de Filtros",
                contentWidth: "400px",
                contentHeight: "auto",
                content: [
                    new sap.m.VBox({
                        items: [
                            new sap.m.Panel({
                                headerText: "Filtros Disponibles",
                                content: [
                                    new sap.m.VBox({
                                        items: aCheckBoxes,
                                        class: "sapUiMediumMargin"
                                    })
                                ]
                            })
                        ],
                        class: "sapUiMediumMargin"
                    })
                ],
                beginButton: new sap.m.Button({
                    text: "Aplicar",
                    type: "Emphasized",
                    press: function() {
                        that.applyFilterConfig();
                        oDialog.close();
                    }
                }),
                endButton: new sap.m.Button({
                    text: "Cancelar",
                    press: function() {
                        // Restaurar estado original
                        that.restoreOriginalFilterConfig();
                        oDialog.close();
                    }
                }),
                afterClose: function() {
                    oDialog.destroy();
                }
            });
            
            // Guardar estado original para cancelar
            this.originalFilterConfig = JSON.parse(JSON.stringify(oData.availableFilters));
            
            oDialog.open();
        },

        /**
         * Aplica la configuración de filtros seleccionada
         */
        applyFilterConfig: function() {
            var oFilterConfigModel = this.getView().getModel("filterConfig");
            var oVisibilityModel = this.getView().getModel("visibility");
            var oData = oFilterConfigModel.getData();
            
            // Validar que al menos un filtro esté visible
            var aVisibleFilters = oData.availableFilters.filter(function(filter) {
                return filter.visible;
            });
            
            if (aVisibleFilters.length === 0) {
                sap.m.MessageToast.show("Debe mantener al menos un filtro visible.");
                return;
            }
            
            // Actualizar la visibilidad en el modelo
            oData.availableFilters.forEach(function(filter) {
                oVisibilityModel.setProperty("/" + filter.key, filter.visible);
            });
            
            // Refrescar el modelo
            oVisibilityModel.refresh(true);
            
            // Forzar actualización de los controles específicos
            var that = this;
            setTimeout(function() {
                var oVBoxNoTarjeta = that.byId("vboxFiltroNoTarjeta");
                var oVBoxUsuario = that.byId("vboxFiltroUsuario");
                var oVBoxEstatus = that.byId("vboxFiltroEstatus");
                var oVBoxFechaCarga = that.byId("vboxFiltroFechaCarga");
                
                if (oVBoxNoTarjeta) {
                    oVBoxNoTarjeta.setVisible(oVisibilityModel.getProperty("/filtroNoTarjeta"));
                }
                if (oVBoxUsuario) {
                    oVBoxUsuario.setVisible(oVisibilityModel.getProperty("/filtroUsuario"));
                }
                if (oVBoxEstatus) {
                    oVBoxEstatus.setVisible(oVisibilityModel.getProperty("/filtroEstatus"));
                }
                if (oVBoxFechaCarga) {
                    oVBoxFechaCarga.setVisible(oVisibilityModel.getProperty("/filtroFechaCarga"));
                }
            }, 100);
            
            // Mostrar mensaje informativo
            var sMessage = "Configuración aplicada. " + aVisibleFilters.length + " filtro(s) visible(s).";
            sap.m.MessageToast.show(sMessage);
        },

        /**
         * Restaura la configuración original de filtros
         */
        restoreOriginalFilterConfig: function() {
            if (this.originalFilterConfig) {
                var oFilterConfigModel = this.getView().getModel("filterConfig");
                var oData = oFilterConfigModel.getData();
                
                // Restaurar configuración original
                oData.availableFilters = JSON.parse(JSON.stringify(this.originalFilterConfig));
                oFilterConfigModel.refresh(true);
            }
        }
    });
});