import Car from '../models/carModel.js';

// Add a new car
export const addCarController = async (req, res) => {
    try {
        const { user, make, model, year, licensePlate, color, fuelType, transmission, mileage, vin } = req.body;
        if (req.user.role !== 'admin' && req.user._id !== user) {
            return res.status(403).json({
                message: "You are not allowed to add a car for another user!",
                status: false,
                data: []
            });
        }

        const newCar = new Car({
            user,
            make,
            model,
            year,
            licensePlate,
            color,
            fuelType,
            transmission,
            mileage,
            vin
        });

        const savedCar = await newCar.save();
        res.status(201).json({
            message: "Car added successfully!",
            status: true,
            data: savedCar
        });
    } catch (error) {
        console.error("Error adding car:", error);
        res.status(500).json({
            message: "Failed to add car",
            status: false,
            data: []
        });
    }
};

// Get all cars
export const getAllCarsController = async (req, res) => {
    try {
        const cars = await Car.find();
        res.status(200).json({
            message: "Cars retrieved successfully!",
            status: true,
            data: cars
        });
    } catch (error) {
        console.error("Error fetching cars:", error);
        res.status(500).json({
            message: "Failed to fetch cars",
            status: false,
            data: []
        });
    }
};

// Get car by ID
export const getCarByIdController = async (req, res) => {
    try {
        const { id } = req.params;
        const car = await Car.findById(id);

        if (!car) {
            return res.status(404).json({
                message: "Car not found!",
                status: false,
                data: []
            });
        }

        if (req.user.role !== 'admin' && car.user?.toString() !== req.user._id) {
            return res.status(403).json({
                message: "You do not have access to this car!",
                status: false,
                data: []
            });
        }

        res.status(200).json({
            message: "Car retrieved successfully!",
            status: true,
            data: car
        });
    } catch (error) {
        console.error("Error fetching car:", error);
        res.status(500).json({
            message: "Failed to fetch car",
            status: false,
            data: []
        });
    }
};

// Get cars by user ID
export const getCarsByUserIdController = async (req, res) => {
    try {
        const { userId } = req.params; // Get userId from request parameters
        if (req.user.role !== 'admin' && req.user._id !== userId) {
            return res.status(403).json({
                message: "You do not have access to these cars!",
                status: false,
                data: []
            });
        }
        const cars = await Car.find({ user: userId }); // Find cars associated with the user ID

        if (cars.length === 0) {
            return res.status(404).json({
                message: "No cars found for this user!",
                status: false,
                data: []
            });
        }

        res.status(200).json({
            message: "Cars retrieved successfully!",
            status: true,
            data: cars
        });
    } catch (error) {
        console.error("Error fetching user cars:", error);
        res.status(500).json({
            message: "Failed to fetch user cars",
            status: false,
            data: []
        });
    }
};

// Remove a car by ID
export const removeCarController = async (req, res) => {
    try {
        const { id } = req.params; // Get car ID from request parameters
        const car = await Car.findById(id);

        if (!car) {
            return res.status(404).json({
                message: "Car not found!",
                status: false,
                data: []
            });
        }

        if (req.user.role !== 'admin' && car.user?.toString() !== req.user._id) {
            return res.status(403).json({
                message: "You do not have permission to delete this car!",
                status: false,
                data: []
            });
        }

        const deletedCar = await Car.findByIdAndDelete(id); // Delete the car

        if (!deletedCar) {
            return res.status(404).json({
                message: "Car not found!",
                status: false,
                data: []
            });
        }

        res.status(200).json({
            message: "Car deleted successfully!",
            status: true,
            data: deletedCar
        });
    } catch (error) {
        console.error("Error deleting car:", error);
        res.status(500).json({
            message: "Failed to delete car",
            status: false,
            data: []
        });
    }
};
